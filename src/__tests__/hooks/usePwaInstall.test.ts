import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  detectIosSafari,
  PWA_INSTALL_DISMISSED_AT_KEY,
  PWA_INSTALL_SNOOZE_MS,
  usePwaInstall,
  type BeforeInstallPromptEvent,
} from '../../hooks/usePwaInstall';

function setNavigatorValues(values: {
  userAgent: string;
  platform?: string;
  maxTouchPoints?: number;
  standalone?: boolean;
}) {
  Object.defineProperty(window.navigator, 'userAgent', {
    configurable: true,
    value: values.userAgent,
  });
  Object.defineProperty(window.navigator, 'platform', {
    configurable: true,
    value: values.platform ?? 'Win32',
  });
  Object.defineProperty(window.navigator, 'maxTouchPoints', {
    configurable: true,
    value: values.maxTouchPoints ?? 0,
  });
  Object.defineProperty(window.navigator, 'standalone', {
    configurable: true,
    value: values.standalone,
  });
}

function mockDisplayMode(standalone: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn((query: string) => ({
      matches: query === '(display-mode: standalone)' ? standalone : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(() => false),
    })),
  });
}

function createBeforeInstallPromptEvent(outcome: 'accepted' | 'dismissed') {
  const prompt = vi.fn().mockResolvedValue(undefined);
  const event = new Event('beforeinstallprompt', { cancelable: true }) as BeforeInstallPromptEvent;
  Object.defineProperty(event, 'prompt', { value: prompt });
  Object.defineProperty(event, 'userChoice', {
    value: Promise.resolve({ outcome, platform: 'web' }),
  });
  return { event, prompt };
}

describe('detectIosSafari', () => {
  it('распознаёт iPhone/iPad Safari и исключает сторонние браузеры и десктоп', () => {
    expect(
      detectIosSafari(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
        'iPhone',
        5,
      ),
    ).toBe(true);

    expect(
      detectIosSafari(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
        'MacIntel',
        5,
      ),
    ).toBe(true);

    expect(
      detectIosSafari(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
        'MacIntel',
        0,
      ),
    ).toBe(false);

    expect(
      detectIosSafari(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/125.0.0.0 Mobile/15E148 Safari/604.1',
        'iPhone',
        5,
      ),
    ).toBe(false);
  });
});

describe('usePwaInstall', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-08-12T10:00:00.000Z'));
    window.localStorage.clear();
    mockDisplayMode(false);
    setNavigatorValues({
      userAgent:
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
      platform: 'Linux armv8l',
      maxTouchPoints: 5,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('перехватывает beforeinstallprompt, вызывает prompt и отслеживает appinstalled', async () => {
    const { result } = renderHook(() => usePwaInstall());

    expect(result.current.canInstall).toBe(false);
    expect(result.current.shouldShowBanner).toBe(false);

    const { event, prompt } = createBeforeInstallPromptEvent('accepted');
    act(() => {
      window.dispatchEvent(event);
    });

    expect(event.defaultPrevented).toBe(true);
    expect(result.current.canNativeInstall).toBe(true);
    expect(result.current.shouldShowBanner).toBe(true);

    let outcome: 'accepted' | 'dismissed' | 'unavailable' = 'unavailable';
    await act(async () => {
      outcome = await result.current.promptInstall();
    });

    expect(prompt).toHaveBeenCalledTimes(1);
    expect(outcome).toBe('accepted');
    expect(result.current.canNativeInstall).toBe(false);

    act(() => {
      window.dispatchEvent(new Event('appinstalled'));
    });

    expect(result.current.isInstalled).toBe(true);
    expect(result.current.shouldShowBanner).toBe(false);
  });

  it('возвращает dismissed, если пользователь отменил нативный диалог установки', async () => {
    const { result } = renderHook(() => usePwaInstall());
    const { event } = createBeforeInstallPromptEvent('dismissed');

    act(() => {
      window.dispatchEvent(event);
    });

    let outcome: 'accepted' | 'dismissed' | 'unavailable' = 'unavailable';
    await act(async () => {
      outcome = await result.current.promptInstall();
    });

    expect(outcome).toBe('dismissed');
    expect(result.current.isInstalled).toBe(false);
  });

  it('определяет установленный режим standalone и не показывает баннер', () => {
    mockDisplayMode(true);
    const { result } = renderHook(() => usePwaInstall());

    expect(result.current.isInstalled).toBe(true);
    expect(result.current.canInstall).toBe(false);
    expect(result.current.shouldShowBanner).toBe(false);
  });

  it('скрывает баннер на 14 дней после dismissBanner и снова показывает после истечения срока', () => {
    setNavigatorValues({
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
      platform: 'iPhone',
      maxTouchPoints: 5,
    });

    const { result, unmount } = renderHook(() => usePwaInstall());
    expect(result.current.isIosInstallAvailable).toBe(true);
    expect(result.current.shouldShowBanner).toBe(true);

    act(() => {
      result.current.dismissBanner();
    });

    expect(result.current.shouldShowBanner).toBe(false);
    expect(window.localStorage.getItem(PWA_INSTALL_DISMISSED_AT_KEY)).toBe(
      String(Date.now()),
    );
    unmount();

    vi.advanceTimersByTime(PWA_INSTALL_SNOOZE_MS - 1000);
    const withinSnooze = renderHook(() => usePwaInstall());
    expect(withinSnooze.result.current.shouldShowBanner).toBe(false);
    withinSnooze.unmount();

    vi.advanceTimersByTime(2000);
    const afterSnooze = renderHook(() => usePwaInstall());
    expect(afterSnooze.result.current.shouldShowBanner).toBe(true);
    afterSnooze.unmount();
  });
});
