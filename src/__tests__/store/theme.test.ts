import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyTheme,
  DARK_MODE_MEDIA_QUERY,
  subscribeToTheme,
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
    vi.restoreAllMocks();
  });

  it('adds dark class when theme is dark', () => {
    const isDark = applyTheme('dark');

    expect(isDark).toBe(true);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('removes dark class when theme is light', () => {
    document.documentElement.classList.add('dark');

    const isDark = applyTheme('light');

    expect(isDark).toBe(false);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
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
    expect(onChange).toHaveBeenLastCalledWith(false);

    mock.emitChange(true);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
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
});
