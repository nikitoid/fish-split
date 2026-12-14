import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BottomSheet } from '../../components/BottomSheet';

function mockMatchMedia(matchesDesktop: boolean, prefersReducedMotion = false) {
  const originalMatchMedia = window.matchMedia;

  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn((query: string) => ({
      matches: query.includes('768px')
        ? matchesDesktop
        : query.includes('prefers-reduced-motion')
          ? prefersReducedMotion
          : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(() => true),
    })),
  });

  return () => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: originalMatchMedia,
    });
  };
}

function mockVisualViewport(initial: {
  innerHeight?: number;
  height?: number;
  offsetTop?: number;
  scale?: number;
} = {}) {
  const originalInnerHeight = window.innerHeight;
  const originalVisualViewport = window.visualViewport;
  const listeners = new Map<string, Set<EventListener>>();

  let innerHeightValue = initial.innerHeight ?? 800;
  const state = {
    height: initial.height ?? 800,
    offsetTop: initial.offsetTop ?? 0,
    scale: initial.scale ?? 1,
  };

  Object.defineProperty(window, 'innerHeight', {
    configurable: true,
    writable: true,
    value: innerHeightValue,
  });

  const viewportMock = {
    get height() {
      return state.height;
    },
    get offsetTop() {
      return state.offsetTop;
    },
    get scale() {
      return state.scale;
    },
    addEventListener: vi.fn((type: string, listener: EventListener) => {
      if (!listeners.has(type)) {
        listeners.set(type, new Set());
      }
      listeners.get(type)?.add(listener);
    }),
    removeEventListener: vi.fn((type: string, listener: EventListener) => {
      listeners.get(type)?.delete(listener);
    }),
  };

  Object.defineProperty(window, 'visualViewport', {
    configurable: true,
    writable: true,
    value: viewportMock,
  });

  const emit = (type: 'resize' | 'scroll') => {
    const event = new Event(type);
    listeners.get(type)?.forEach((listener) => {
      listener(event);
    });
  };

  const update = (next: {
    innerHeight?: number;
    height?: number;
    offsetTop?: number;
    scale?: number;
  }) => {
    if (typeof next.innerHeight === 'number') {
      innerHeightValue = next.innerHeight;
      Object.defineProperty(window, 'innerHeight', {
        configurable: true,
        writable: true,
        value: innerHeightValue,
      });
    }
    if (typeof next.height === 'number') {
      state.height = next.height;
    }
    if (typeof next.offsetTop === 'number') {
      state.offsetTop = next.offsetTop;
    }
    if (typeof next.scale === 'number') {
      state.scale = next.scale;
    }
    emit('resize');
  };

  const restore = () => {
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      writable: true,
      value: originalInnerHeight,
    });
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      writable: true,
      value: originalVisualViewport,
    });
  };

  return { update, restore };
}

describe('BottomSheet', () => {
  let restoreMatchMedia: (() => void) | null = null;
  let restoreViewport: (() => void) | null = null;

  afterEach(() => {
    restoreMatchMedia?.();
    restoreMatchMedia = null;
    restoreViewport?.();
    restoreViewport = null;
  });

  it('рендерит Dialog на десктопе с заголовком, описанием, контентом, sticky-футером и кнопкой закрытия', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    restoreMatchMedia = mockMatchMedia(true);

    render(
      <BottomSheet
        isOpen
        onClose={onClose}
        title="Новая трата"
        description="Введите сумму и плательщика"
        footer={<button type="button">Сохранить трату</button>}
      >
        <p>Содержимое формы</p>
      </BottomSheet>,
    );

    expect(screen.getByRole('heading', { name: 'Новая трата' })).toBeInTheDocument();
    expect(screen.getByText('Введите сумму и плательщика')).toBeInTheDocument();
    expect(screen.getByText('Содержимое формы')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Сохранить трату' })).toBeInTheDocument();

    const dialogOverlay = document.querySelector('[data-state="open"].fixed.inset-0.z-50');
    expect(dialogOverlay).toBeInTheDocument();
    expect(dialogOverlay).toHaveClass('bg-black/60', 'md:backdrop-blur-[2px]');
    expect(dialogOverlay).not.toHaveClass('backdrop-blur-[2px]');

    const closeBtn = screen.getByRole('button', { name: 'Закрыть' });
    await user.click(closeBtn);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('рендерит Drawer на мобильном с заголовком, контентом, sticky-футером и вызывает onClose', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    restoreMatchMedia = mockMatchMedia(false);

    render(
      <BottomSheet
        isOpen
        onClose={onClose}
        title="Настройки"
        footer={<button type="button">Готово</button>}
      >
        <p>Мобильный контент</p>
      </BottomSheet>,
    );

    expect(screen.getByRole('heading', { name: 'Настройки' })).toBeInTheDocument();
    expect(screen.getByText('Мобильный контент')).toBeInTheDocument();

    const footerButton = screen.getByRole('button', { name: 'Готово' });
    expect(footerButton).toBeInTheDocument();
    expect(footerButton.parentElement).toHaveClass('bg-surface-1/98');
    expect(footerButton.parentElement).not.toHaveClass('backdrop-blur-md');

    const overlay = document.querySelector('[data-vaul-overlay]');
    expect(overlay).toBeInTheDocument();
    expect(overlay).toHaveClass('bg-black/60');
    expect(overlay).not.toHaveClass('backdrop-blur-xs');

    const closeBtn = screen.getByRole('button', { name: 'Закрыть' });
    await user.click(closeBtn);
    expect(onClose).toHaveBeenCalled();
  });

  it('включает отодвигание заднего плана на мобильном при обычном motion и отключает при prefers-reduced-motion', async () => {
    restoreMatchMedia = mockMatchMedia(false, false);

    const { unmount } = render(
      <>
        <div vaul-drawer-wrapper="" data-testid="wrapper">
          Фон
        </div>
        <BottomSheet isOpen onClose={vi.fn()} title="Шторка">
          <p>Контент</p>
        </BottomSheet>
      </>,
    );

    const wrapper = screen.getByTestId('wrapper');
    await waitFor(() => {
      expect(wrapper.style.transform).not.toBe('');
    });

    unmount();
    restoreMatchMedia();
    restoreMatchMedia = mockMatchMedia(false, true);

    render(
      <>
        <div vaul-drawer-wrapper="" data-testid="wrapper">
          Фон
        </div>
        <BottomSheet isOpen onClose={vi.fn()} title="Шторка без анимации">
          <p>Контент</p>
        </BottomSheet>
      </>,
    );

    const reducedWrapper = screen.getByTestId('wrapper');
    expect(reducedWrapper.style.transform).toBe('');
  });

  it('переводит фокус с триггера на контейнер Drawer на мобильном при открытии', async () => {
    restoreMatchMedia = mockMatchMedia(false);

    const { rerender } = render(
      <>
        <button type="button">Открыть</button>
        <BottomSheet isOpen={false} onClose={vi.fn()} title="Шторка">
          <input type="text" aria-label="Поле ввода" />
        </BottomSheet>
      </>,
    );

    const trigger = screen.getByRole('button', { name: 'Открыть' });
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    rerender(
      <>
        <button type="button">Открыть</button>
        <BottomSheet isOpen onClose={vi.fn()} title="Шторка">
          <input type="text" aria-label="Поле ввода" />
        </BottomSheet>
      </>,
    );

    await waitFor(() => {
      const dialog = screen.getByRole('dialog');
      expect(document.activeElement).toBe(dialog);
    });
    expect(document.activeElement).not.toBe(trigger);
  });

  it('сбрасывает bottom и maxHeight после закрытия клавиатуры даже при потере фокуса с поля ввода', async () => {
    const user = userEvent.setup();
    restoreMatchMedia = mockMatchMedia(false);
    const viewport = mockVisualViewport({ innerHeight: 800, height: 800, offsetTop: 0, scale: 1 });
    restoreViewport = viewport.restore;

    render(
      <BottomSheet isOpen onClose={vi.fn()} title="Новая вылазка">
        <input type="text" aria-label="Имя рыбака" />
        <button type="button">Добавить</button>
      </BottomSheet>,
    );

    const drawer = document.querySelector('[data-vaul-drawer]') as HTMLElement;
    expect(drawer).toBeInTheDocument();

    const input = screen.getByLabelText('Имя рыбака');
    const addButton = screen.getByRole('button', { name: 'Добавить' });

    await user.click(input);
    expect(document.activeElement).toBe(input);

    // Имитируем пошаговую анимацию открытия виртуальной клавиатуры
    act(() => {
      viewport.update({ height: 650 });
    });
    act(() => {
      viewport.update({ height: 500 });
    });
    act(() => {
      viewport.update({ height: 450 });
    });

    await waitFor(() => {
      expect(drawer.style.bottom).toBe('350px');
      expect(drawer.style.maxHeight).toBe(`${Math.floor(450 * 0.92)}px`);
    });
    expect(drawer.style.height).toBe('');

    // Нажатие на кнопку переводит фокус с input на button, затем клавиатура закрывается
    await user.click(addButton);
    expect(document.activeElement).toBe(addButton);

    act(() => {
      viewport.update({ height: 800 });
    });

    await waitFor(() => {
      expect(drawer.style.bottom).toBe('');
      expect(drawer.style.maxHeight).toBe('');
      expect(drawer.style.height).toBe('');
    });
  });

  it('не добавляет inline-отступы при синхронном изменении layout и visual viewport (resizes-content)', async () => {
    restoreMatchMedia = mockMatchMedia(false);
    const viewport = mockVisualViewport({ innerHeight: 800, height: 800, offsetTop: 0, scale: 1 });
    restoreViewport = viewport.restore;

    render(
      <BottomSheet isOpen onClose={vi.fn()} title="Новая вылазка">
        <input type="text" aria-label="Имя рыбака" />
      </BottomSheet>,
    );

    const drawer = document.querySelector('[data-vaul-drawer]') as HTMLElement;
    expect(drawer).toBeInTheDocument();

    act(() => {
      viewport.update({ innerHeight: 480, height: 480 });
    });

    await waitFor(() => {
      expect(drawer.style.bottom).toBe('');
      expect(drawer.style.maxHeight).toBe('');
      expect(drawer.style.height).toBe('');
    });
  });

  it('не сдвигает Drawer при pinch-zoom (scale > 1.01)', async () => {
    restoreMatchMedia = mockMatchMedia(false);
    const viewport = mockVisualViewport({ innerHeight: 800, height: 800, offsetTop: 0, scale: 1 });
    restoreViewport = viewport.restore;

    render(
      <BottomSheet isOpen onClose={vi.fn()} title="Новая вылазка">
        <input type="text" aria-label="Имя рыбака" />
      </BottomSheet>,
    );

    const drawer = document.querySelector('[data-vaul-drawer]') as HTMLElement;
    expect(drawer).toBeInTheDocument();

    act(() => {
      viewport.update({ height: 500, scale: 1.5 });
    });

    await waitFor(() => {
      expect(drawer.style.bottom).toBe('');
      expect(drawer.style.maxHeight).toBe('');
      expect(drawer.style.height).toBe('');
    });
  });
});
