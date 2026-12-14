import type { ThemeMode } from '../types';

export const DARK_MODE_MEDIA_QUERY = '(prefers-color-scheme: dark)';

function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(DARK_MODE_MEDIA_QUERY).matches;
}

/** Resolves whether dark mode should be active for a given ThemeMode. */
export function resolveIsDark(theme: ThemeMode): boolean {
  if (theme === 'dark') {
    return true;
  }
  if (theme === 'light') {
    return false;
  }
  return getSystemPrefersDark();
}

/** Applies the resolved dark class on the target root element and returns whether dark mode is active. */
export function applyTheme(
  theme: ThemeMode,
  root: HTMLElement | null = typeof document !== 'undefined' ? document.documentElement : null,
): boolean {
  const isDark = resolveIsDark(theme);
  if (root) {
    root.classList.toggle('dark', isDark);
  }
  return isDark;
}

/** Applies the theme and subscribes to OS color-scheme changes when theme === 'system'. */
export function subscribeToTheme(
  theme: ThemeMode,
  onChange?: (isDark: boolean) => void,
  root: HTMLElement | null = typeof document !== 'undefined' ? document.documentElement : null,
): () => void {
  const initialIsDark = applyTheme(theme, root);
  onChange?.(initialIsDark);

  if (theme !== 'system' || typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }

  const mediaQuery = window.matchMedia(DARK_MODE_MEDIA_QUERY);
  const handleChange = (event: MediaQueryListEvent) => {
    if (root) {
      root.classList.toggle('dark', event.matches);
    }
    onChange?.(event.matches);
  };

  if (typeof mediaQuery.addEventListener === 'function') {
    mediaQuery.addEventListener('change', handleChange);
    return () => {
      mediaQuery.removeEventListener('change', handleChange);
    };
  }

  if (typeof mediaQuery.addListener === 'function') {
    mediaQuery.addListener(handleChange);
    return () => {
      mediaQuery.removeListener(handleChange);
    };
  }

  return () => {};
}
