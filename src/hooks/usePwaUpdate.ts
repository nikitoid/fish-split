import { useCallback, useEffect, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

export const AUTO_UPDATE_CHECK_COOLDOWN_MS = 30 * 60 * 1000;
export const PERIODIC_UPDATE_CHECK_MS = 60 * 60 * 1000;

export type UpdateCheckResult = 'update-available' | 'up-to-date' | 'unsupported';

export interface UsePwaUpdateResult {
  needRefresh: boolean;
  showUpdateBanner: boolean;
  hasHiddenUpdate: boolean;
  offlineReady: boolean;
  isCheckingForUpdate: boolean;
  updateServiceWorker: () => Promise<void>;
  dismissUpdate: () => void;
  checkForUpdates: () => Promise<UpdateCheckResult>;
}

/** Manages Service Worker update availability, background checks, and explicit reload trigger via vite-plugin-pwa. */
export function usePwaUpdate(): UsePwaUpdateResult {
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const lastCheckAtRef = useRef<number>(Date.now());
  const [isBannerDismissed, setIsBannerDismissed] = useState(false);
  const [isCheckingForUpdate, setIsCheckingForUpdate] = useState(false);

  const {
    needRefresh: [needRefresh],
    offlineReady: [offlineReady],
    updateServiceWorker: swUpdateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      registrationRef.current = registration ?? null;
      lastCheckAtRef.current = Date.now();
    },
  });

  useEffect(() => {
    if (!needRefresh) {
      setIsBannerDismissed(false);
    }
  }, [needRefresh]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    const triggerAutoCheck = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return;
      }
      const registration = registrationRef.current;
      if (!registration) {
        return;
      }
      const now = Date.now();
      if (now - lastCheckAtRef.current < AUTO_UPDATE_CHECK_COOLDOWN_MS) {
        return;
      }
      lastCheckAtRef.current = now;
      void registration.update().catch(() => {});
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        triggerAutoCheck();
      }
    };

    const handleOnline = () => {
      triggerAutoCheck();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleOnline);
    const intervalId = window.setInterval(triggerAutoCheck, PERIODIC_UPDATE_CHECK_MS);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleOnline);
      window.clearInterval(intervalId);
    };
  }, []);

  const updateServiceWorker = useCallback(async () => {
    await swUpdateServiceWorker(true);
  }, [swUpdateServiceWorker]);

  const dismissUpdate = useCallback(() => {
    setIsBannerDismissed(true);
  }, []);

  const checkForUpdates = useCallback(async (): Promise<UpdateCheckResult> => {
    if (needRefresh) {
      setIsBannerDismissed(false);
      return 'update-available';
    }

    const registration = registrationRef.current;
    if (!registration) {
      return 'unsupported';
    }

    setIsCheckingForUpdate(true);
    try {
      await registration.update();
      lastCheckAtRef.current = Date.now();
      if (registration.waiting || registration.installing) {
        return 'update-available';
      }
      return 'up-to-date';
    } finally {
      setIsCheckingForUpdate(false);
    }
  }, [needRefresh]);

  const showUpdateBanner = needRefresh && !isBannerDismissed;
  const hasHiddenUpdate = needRefresh && isBannerDismissed;

  return {
    needRefresh,
    showUpdateBanner,
    hasHiddenUpdate,
    offlineReady,
    isCheckingForUpdate,
    updateServiceWorker,
    dismissUpdate,
    checkForUpdates,
  };
}
