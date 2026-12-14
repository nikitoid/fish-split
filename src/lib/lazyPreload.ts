import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type LazyPreloadableComponent<T extends ComponentType<any>> = LazyExoticComponent<T> & {
  preload: () => Promise<{ default: T }>;
};

/** Wraps React.lazy with a cached `.preload()` helper so chunks can be warmed up before opening. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyWithPreload<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
): LazyPreloadableComponent<T> {
  let cachedPromise: Promise<{ default: T }> | null = null;

  const load = (): Promise<{ default: T }> => {
    if (!cachedPromise) {
      cachedPromise = factory().catch((error: unknown) => {
        cachedPromise = null;
        throw error;
      });
    }
    return cachedPromise;
  };

  const Component = lazy(load) as LazyPreloadableComponent<T>;
  Component.preload = load;
  return Component;
}

/** Schedules non-blocking background preloading during browser idle time with cleanup support. */
export function scheduleIdlePreload(
  loaders: ReadonlyArray<() => Promise<unknown>>,
  timeoutMs = 1500,
): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const run = () => {
    for (const loader of loaders) {
      void loader().catch(() => {});
    }
  };

  if (typeof window.requestIdleCallback === 'function') {
    const idleId = window.requestIdleCallback(run, { timeout: timeoutMs });
    return () => {
      if (typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleId);
      }
    };
  }

  const timerId = window.setTimeout(run, 300);
  return () => {
    window.clearTimeout(timerId);
  };
}
