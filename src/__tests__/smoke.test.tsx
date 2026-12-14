import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import App from '../App';

describe('Smoke test: базовое окружение Fish&Split', () => {
  it('рендерит корневой компонент <App /> и отображает заголовок Fish&Split', () => {
    render(<App />);
    const heading = screen.getByRole('heading', { name: /Fish&Split/i });
    expect(heading).toBeInTheDocument();
  });

  it('поддерживает матчеры @testing-library/jest-dom', () => {
    render(<App />);
    expect(screen.getByRole('main')).toBeInTheDocument();
  });

  it('предоставляет глобальную indexedDB в jsdom через fake-indexeddb', () => {
    expect(globalThis.indexedDB).toBeDefined();
    expect(typeof globalThis.indexedDB.open).toBe('function');
  });

  it('оборачивает экранный контент в контейнер [vaul-drawer-wrapper] для сдвига фона шторками', () => {
    const { container } = render(<App />);
    expect(container.querySelector('[vaul-drawer-wrapper]')).toBeInTheDocument();
  });
});
