import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockUpdateServiceWorker = vi.fn<(reloadPage?: boolean) => Promise<void>>();
const mockSetNeedRefresh = vi.fn<(value: boolean) => void>();
const mockSetOfflineReady = vi.fn<(value: boolean) => void>();
let mockNeedRefreshValue = false;
let mockOfflineReadyValue = false;
let capturedOptions: {
  onRegisteredSW?: (swUrl: string, registration: ServiceWorkerRegistration | undefined) => void;
} | null = null;

vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: (options?: {
    onRegisteredSW?: (swUrl: string, registration: ServiceWorkerRegistration | undefined) => void;
  }) => {
    capturedOptions = options ?? null;
    return {
      needRefresh: [mockNeedRefreshValue, mockSetNeedRefresh],
      offlineReady: [mockOfflineReadyValue, mockSetOfflineReady],
      updateServiceWorker: mockUpdateServiceWorker,
    };
  },
}));

import { AUTO_UPDATE_CHECK_COOLDOWN_MS, usePwaUpdate } from '../../hooks/usePwaUpdate';

describe('usePwaUpdate', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-08-12T10:00:00.000Z'));
    mockNeedRefreshValue = false;
    mockOfflineReadyValue = false;
    capturedOptions = null;
    mockUpdateServiceWorker.mockReset().mockResolvedValue(undefined);
    mockSetNeedRefresh.mockReset();
    mockSetOfflineReady.mockReset();
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: true,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('скрывает баннер при dismissUpdate, сохраняя needRefresh и выставляя hasHiddenUpdate', async () => {
    mockNeedRefreshValue = true;
    const { result } = renderHook(() => usePwaUpdate());

    expect(result.current.needRefresh).toBe(true);
    expect(result.current.showUpdateBanner).toBe(true);
    expect(result.current.hasHiddenUpdate).toBe(false);

    act(() => {
      result.current.dismissUpdate();
    });

    expect(result.current.needRefresh).toBe(true);
    expect(result.current.showUpdateBanner).toBe(false);
    expect(result.current.hasHiddenUpdate).toBe(true);
    expect(mockSetNeedRefresh).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.updateServiceWorker();
    });

    expect(mockUpdateServiceWorker).toHaveBeenCalledWith(true);
  });

  it('проверяет обновления вручную через registration.update() и переоткрывает скрытый баннер', async () => {
    const mockRegistration = {
      waiting: null,
      installing: null,
      update: vi.fn().mockResolvedValue(undefined),
    } as unknown as ServiceWorkerRegistration;

    const { result, rerender } = renderHook(() => usePwaUpdate());

    let res = await result.current.checkForUpdates();
    expect(res).toBe('unsupported');

    act(() => {
      capturedOptions?.onRegisteredSW?.('/sw.js', mockRegistration);
    });

    await act(async () => {
      res = await result.current.checkForUpdates();
    });
    expect(mockRegistration.update).toHaveBeenCalledTimes(1);
    expect(res).toBe('up-to-date');

    (mockRegistration as { waiting: ServiceWorker | null }).waiting = {} as ServiceWorker;
    await act(async () => {
      res = await result.current.checkForUpdates();
    });
    expect(res).toBe('update-available');

    mockNeedRefreshValue = true;
    rerender();
    act(() => {
      result.current.dismissUpdate();
    });
    expect(result.current.showUpdateBanner).toBe(false);

    await act(async () => {
      res = await result.current.checkForUpdates();
    });
    expect(res).toBe('update-available');
    expect(result.current.showUpdateBanner).toBe(true);
  });

  it('автоматически проверяет обновления при возврате в приложение и восстановлении сети с троттлингом', () => {
    const mockRegistration = {
      waiting: null,
      installing: null,
      update: vi.fn().mockResolvedValue(undefined),
    } as unknown as ServiceWorkerRegistration;

    renderHook(() => usePwaUpdate());

    act(() => {
      capturedOptions?.onRegisteredSW?.('/sw.js', mockRegistration);
    });

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    });

    // Сразу после регистрации срабатывает cooldown — повторной проверки нет
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(mockRegistration.update).not.toHaveBeenCalled();

    // После истечения cooldown проверка выполняется
    vi.advanceTimersByTime(AUTO_UPDATE_CHECK_COOLDOWN_MS);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(mockRegistration.update).toHaveBeenCalledTimes(1);

    // Сразу после этого событие online не дёргает update() повторно
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(mockRegistration.update).toHaveBeenCalledTimes(1);

    // После очередного cooldown событие online запускает проверку
    vi.advanceTimersByTime(AUTO_UPDATE_CHECK_COOLDOWN_MS);
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(mockRegistration.update).toHaveBeenCalledTimes(2);
  });
});
