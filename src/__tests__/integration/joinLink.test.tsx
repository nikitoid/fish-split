import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { resetDB } from '../../storage/db';
import { resetFirebaseServicesForTests } from '../../sync/firebaseConfig';

describe('joinLink integration', () => {
  beforeEach(async () => {
    await resetDB();
    resetFirebaseServicesForTests();
    window.history.replaceState(null, '', '/');
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: vi.fn((query: string) => ({
        matches: query.includes('768px'),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(() => true),
      })),
    });
  });

  afterEach(async () => {
    window.history.replaceState(null, '', '/');
    await resetDB();
  });

  it('при старте с ?join=ab12cd автоматически открывает экран подключения и очищает URL', async () => {
    window.history.replaceState(null, '', '/?join=ab12cd');

    render(<App />);

    expect(
      await screen.findByRole('heading', { name: 'Присоединиться по коду' }),
    ).toBeInTheDocument();
    const codeInput = screen.getByLabelText(/Код поездки/i) as HTMLInputElement;
    expect(codeInput.value).toBe('AB12CD');

    await waitFor(() => {
      expect(window.location.search).toBe('');
      expect(screen.queryByLabelText('Загрузка поездок')).not.toBeInTheDocument();
    });
  });

  it('очищает только параметр join и сохраняет остальные query-параметры и hash', async () => {
    window.history.replaceState(null, '', '/?foo=1&join=XY98ZT#section');

    render(<App />);

    expect(
      await screen.findByRole('heading', { name: 'Присоединиться по коду' }),
    ).toBeInTheDocument();
    const codeInput = screen.getByLabelText(/Код поездки/i) as HTMLInputElement;
    expect(codeInput.value).toBe('XY98ZT');

    await waitFor(() => {
      expect(window.location.search).toBe('?foo=1');
      expect(window.location.hash).toBe('#section');
      expect(screen.queryByLabelText('Загрузка поездок')).not.toBeInTheDocument();
    });
  });
});
