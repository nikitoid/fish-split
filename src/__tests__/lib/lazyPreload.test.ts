import { afterEach, describe, expect, it, vi } from 'vitest';
import { lazyWithPreload, scheduleIdlePreload } from '@/lib/lazyPreload';

function DummyComponent() {
  return null;
}

describe('lazyWithPreload', () => {
  it('кеширует промис при повторных вызовах preload()', async () => {
    const factory = vi.fn().mockResolvedValue({ default: DummyComponent });
    const LazyDummy = lazyWithPreload(factory);

    const first = LazyDummy.preload();
    const second = LazyDummy.preload();

    expect(first).toBe(second);
    await expect(first).resolves.toEqual({ default: DummyComponent });
    expect(factory).toHaveBeenCalledTimes(1);
  });

  it('сбрасывает кеш при ошибке загрузки для возможности повтора', async () => {
    const factory = vi
      .fn<() => Promise<{ default: typeof DummyComponent }>>()
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({ default: DummyComponent });

    const LazyDummy = lazyWithPreload(factory);

    await expect(LazyDummy.preload()).rejects.toThrow('Network error');
    await expect(LazyDummy.preload()).resolves.toEqual({ default: DummyComponent });
    expect(factory).toHaveBeenCalledTimes(2);
  });
});

describe('scheduleIdlePreload', () => {
  const originalRequestIdleCallback = window.requestIdleCallback;
  const originalCancelIdleCallback = window.cancelIdleCallback;

  afterEach(() => {
    window.requestIdleCallback = originalRequestIdleCallback;
    window.cancelIdleCallback = originalCancelIdleCallback;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('использует requestIdleCallback при наличии и отменяет задачу при cleanup', () => {
    const requestIdleSpy = vi.fn((cb: IdleRequestCallback) => {
      cb({ didTimeout: false, timeRemaining: () => 50 });
      return 42;
    });
    const cancelIdleSpy = vi.fn();

    window.requestIdleCallback = requestIdleSpy;
    window.cancelIdleCallback = cancelIdleSpy;

    const loader = vi.fn().mockResolvedValue(undefined);
    const cleanup = scheduleIdlePreload([loader], 1200);

    expect(requestIdleSpy).toHaveBeenCalledWith(expect.any(Function), { timeout: 1200 });
    expect(loader).toHaveBeenCalledTimes(1);

    cleanup();
    expect(cancelIdleSpy).toHaveBeenCalledWith(42);
  });

  it('использует setTimeout fallback без requestIdleCallback, отменяет по cleanup и гасит ошибки', async () => {
    vi.useFakeTimers();
    // @ts-expect-error testing Safari/jsdom fallback when requestIdleCallback is absent
    delete window.requestIdleCallback;
    // @ts-expect-error testing Safari/jsdom fallback when cancelIdleCallback is absent
    delete window.cancelIdleCallback;

    const okLoader = vi.fn().mockResolvedValue('ok');
    const failingLoader = vi.fn().mockRejectedValue(new Error('Prefetch failed'));

    const cleanup = scheduleIdlePreload([okLoader, failingLoader]);

    expect(okLoader).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(300);

    expect(okLoader).toHaveBeenCalledTimes(1);
    expect(failingLoader).toHaveBeenCalledTimes(1);

    const lateLoader = vi.fn().mockResolvedValue('late');
    const cleanupLate = scheduleIdlePreload([lateLoader]);
    cleanupLate();
    await vi.advanceTimersByTimeAsync(300);
    expect(lateLoader).not.toHaveBeenCalled();

    cleanup();
  });
});
