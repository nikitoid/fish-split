import { beforeEach, describe, expect, it, vi } from 'vitest';
import indexHtml from '../../../index.html?raw';
import {
  applyTheme,
  DARK_MODE_MEDIA_QUERY,
  readCachedTheme,
  subscribeToTheme,
  THEME_COLOR_DARK,
  THEME_COLOR_LIGHT,
  THEME_STORAGE_KEY,
  writeCachedTheme,
} from '../../store/theme';

type MediaChangeListener = (event: MediaQueryListEvent) => void;

function createMockMatchMedia(initialMatches: boolean) {
  let currentMatches = initialMatches;
  const listeners = new Set<MediaChangeListener>();

  const mql = {
    media: DARK_MODE_MEDIA_QUERY,
    get matches() {
      return currentMatches;
    },
    onchange: null,
    addEventListener: vi.fn((event: string, listener: EventListenerOrEventListenerObject) => {
      if (event === 'change' && typeof listener === 'function') {
        listeners.add(listener as MediaChangeListener);
      }
    }),
    removeEventListener: vi.fn((event: string, listener: EventListenerOrEventListenerObject) => {
      if (event === 'change' && typeof listener === 'function') {
        listeners.delete(listener as MediaChangeListener);
      }
    }),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(() => true),
  } as unknown as MediaQueryList;

  const matchMediaMock = vi.fn().mockReturnValue(mql);
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: matchMediaMock,
  });

  function emitChange(nextMatches: boolean) {
    currentMatches = nextMatches;
    const event = {
      matches: nextMatches,
      media: DARK_MODE_MEDIA_QUERY,
    } as MediaQueryListEvent;
    for (const listener of Array.from(listeners)) {
      listener(event);
    }
  }

  return {
    mql,
    matchMediaMock,
    emitChange,
    listenerCount: () => listeners.size,
  };
}

describe('theme', () => {
  beforeEach(() => {
    document.documentElement.classList.remove('dark');
    window.localStorage.removeItem(THEME_STORAGE_KEY);
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'theme-color');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', THEME_COLOR_LIGHT);
    vi.restoreAllMocks();
  });

  it('adds dark class and updates theme-color meta when theme is dark', () => {
    const isDark = applyTheme('dark');

    expect(isDark).toBe(true);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe(
      THEME_COLOR_DARK,
    );
  });

  it('removes dark class and updates theme-color meta when theme is light', () => {
    document.documentElement.classList.add('dark');

    const isDark = applyTheme('light');

    expect(isDark).toBe(false);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe(
      THEME_COLOR_LIGHT,
    );
  });

  it('follows matchMedia when theme is system and reacts to change events', () => {
    const mock = createMockMatchMedia(true);
    const onChange = vi.fn();

    const unsubscribe = subscribeToTheme('system', onChange);

    expect(mock.matchMediaMock).toHaveBeenCalledWith(DARK_MODE_MEDIA_QUERY);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(onChange).toHaveBeenLastCalledWith(true);
    expect(mock.listenerCount()).toBe(1);

    mock.emitChange(false);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe(
      THEME_COLOR_LIGHT,
    );
    expect(onChange).toHaveBeenLastCalledWith(false);

    mock.emitChange(true);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe(
      THEME_COLOR_DARK,
    );
    expect(onChange).toHaveBeenLastCalledWith(true);

    unsubscribe();
    expect(mock.listenerCount()).toBe(0);

    mock.emitChange(false);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('does not subscribe to matchMedia when theme is light or dark', () => {
    const mock = createMockMatchMedia(true);

    const unsubscribeLight = subscribeToTheme('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(mock.listenerCount()).toBe(0);

    mock.emitChange(true);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    unsubscribeLight();

    const unsubscribeDark = subscribeToTheme('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(mock.listenerCount()).toBe(0);
    unsubscribeDark();
  });

  it('reads and writes cached theme in localStorage safely', () => {
    expect(readCachedTheme()).toBeNull();

    writeCachedTheme('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(readCachedTheme()).toBe('dark');

    writeCachedTheme('light');
    expect(readCachedTheme()).toBe('light');

    writeCachedTheme('system');
    expect(readCachedTheme()).toBe('system');

    window.localStorage.setItem(THEME_STORAGE_KEY, 'invalid-mode');
    expect(readCachedTheme()).toBeNull();

    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage blocked');
    });

    expect(readCachedTheme()).toBeNull();
    expect(() => writeCachedTheme('dark')).not.toThrow();
  });

  it('applies dark class synchronously from the index.html boot script', () => {
    const headMatch = indexHtml.match(/<head>([\s\S]*?)<\/head>/);
    expect(headMatch).not.toBeNull();
    const scriptMatch = headMatch?.[1].match(/<script>([\s\S]*?)<\/script>/);
    expect(scriptMatch).not.toBeNull();

    const runBootScript = new Function(scriptMatch![1]);

    // Cached 'dark' activates dark mode even when OS prefers light
    createMockMatchMedia(false);
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    document.documentElement.classList.remove('dark');
    runBootScript();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe(
      THEME_COLOR_DARK,
    );

    // Cached 'light' disables dark mode even when OS prefers dark
    createMockMatchMedia(true);
    window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
    document.documentElement.classList.add('dark');
    runBootScript();
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe(
      THEME_COLOR_LIGHT,
    );

    // Cached 'system' follows OS preference (dark -> true, light -> false)
    window.localStorage.setItem(THEME_STORAGE_KEY, 'system');
    createMockMatchMedia(true);
    runBootScript();
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    createMockMatchMedia(false);
    runBootScript();
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    // Empty or invalid storage falls back to 'system'
    window.localStorage.removeItem(THEME_STORAGE_KEY);
    createMockMatchMedia(true);
    runBootScript();
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    window.localStorage.setItem(THEME_STORAGE_KEY, 'unknown');
    createMockMatchMedia(false);
    runBootScript();
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
});
