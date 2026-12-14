import { useCallback, useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms?: string[];
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export const PWA_INSTALL_DISMISSED_AT_KEY = 'fishsplit:pwa-install-dismissed-at';
export const PWA_INSTALL_SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;

export interface UsePwaInstallResult {
  isInstalled: boolean;
  canNativeInstall: boolean;
  isIosInstallAvailable: boolean;
  canInstall: boolean;
  shouldShowBanner: boolean;
  promptInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  dismissBanner: () => void;
}

/** Detects whether the current browser is iOS/iPadOS Safari (where beforeinstallprompt is unavailable). */
export function detectIosSafari(
  userAgent: string,
  platform: string,
  maxTouchPoints: number,
): boolean {
  const isIosDevice =
    /iphone|ipad|ipod/i.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1);
  if (!isIosDevice) {
    return false;
  }
  const hasSafari = /safari/i.test(userAgent);
  const isOtherBrowser = /crios|fxios|edgios|opios|yabrowser|chrome|android/i.test(userAgent);
  return hasSafari && !isOtherBrowser;
}

function checkIsStandalone(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const matchStandalone =
    typeof window.matchMedia === 'function' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: window-controls-overlay)').matches);
  const iosStandalone =
    typeof navigator !== 'undefined' &&
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return Boolean(matchStandalone || iosStandalone);
}

function readIsSnoozed(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    const raw = window.localStorage.getItem(PWA_INSTALL_DISMISSED_AT_KEY);
    if (!raw) {
      return false;
    }
    const dismissedAt = Number(raw);
    if (!Number.isFinite(dismissedAt)) {
      return false;
    }
    return Date.now() - dismissedAt < PWA_INSTALL_SNOOZE_MS;
  } catch {
    return false;
  }
}

function clearSnoozeStorage(): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.removeItem(PWA_INSTALL_DISMISSED_AT_KEY);
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}

function writeSnoozeStorage(timestamp: number): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(PWA_INSTALL_DISMISSED_AT_KEY, String(timestamp));
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}

/** Manages PWA installability, iOS Safari fallback detection, and 14-day banner snooze state. */
export function usePwaInstall(): UsePwaInstallResult {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => checkIsStandalone());
  const [isDismissed, setIsDismissed] = useState<boolean>(() => readIsSnoozed());
  const [isIosSafari] = useState<boolean>(() => {
    if (typeof navigator === 'undefined') {
      return false;
    }
    return detectIosSafari(
      navigator.userAgent ?? '',
      navigator.platform ?? '',
      navigator.maxTouchPoints ?? 0,
    );
  });

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setIsDismissed(false);
      clearSnoozeStorage();
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    const mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(display-mode: standalone)')
        : null;

    const handleDisplayModeChange = () => {
      if (checkIsStandalone()) {
        setIsInstalled(true);
        setDeferredPrompt(null);
      }
    };

    if (mediaQuery) {
      if (typeof mediaQuery.addEventListener === 'function') {
        mediaQuery.addEventListener('change', handleDisplayModeChange);
      } else if (typeof mediaQuery.addListener === 'function') {
        mediaQuery.addListener(handleDisplayModeChange);
      }
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      if (mediaQuery) {
        if (typeof mediaQuery.removeEventListener === 'function') {
          mediaQuery.removeEventListener('change', handleDisplayModeChange);
        } else if (typeof mediaQuery.removeListener === 'function') {
          mediaQuery.removeListener(handleDisplayModeChange);
        }
      }
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) {
      return 'unavailable';
    }
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    setDeferredPrompt(null);
    return outcome;
  }, [deferredPrompt]);

  const dismissBanner = useCallback(() => {
    writeSnoozeStorage(Date.now());
    setIsDismissed(true);
  }, []);

  const canNativeInstall = !isInstalled && deferredPrompt !== null;
  const isIosInstallAvailable = !isInstalled && !canNativeInstall && isIosSafari;
  const canInstall = canNativeInstall || isIosInstallAvailable;
  const shouldShowBanner = canInstall && !isDismissed;

  return {
    isInstalled,
    canNativeInstall,
    isIosInstallAvailable,
    canInstall,
    shouldShowBanner,
    promptInstall,
    dismissBanner,
  };
}
