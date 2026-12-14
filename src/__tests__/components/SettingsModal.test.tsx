import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SettingsModal } from '../../components/SettingsModal';
import type { AppSettings } from '../../types';

const DEFAULT_SETTINGS: AppSettings = {
  roundSettlements: true,
  theme: 'system',
};

describe('SettingsModal', () => {
  beforeEach(() => {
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

  it('переключает округление переводов и тему оформления', async () => {
    const user = userEvent.setup();
    const onUpdateSettings = vi.fn().mockResolvedValue(undefined);

    render(
      <SettingsModal
        isOpen={true}
        onClose={vi.fn()}
        settings={DEFAULT_SETTINGS}
        onUpdateSettings={onUpdateSettings}
        isFirebaseEnabled={false}
        authUser={null}
        isOnline={true}
        syncStatus="local"
        onSignInGoogle={vi.fn()}
        onSignOut={vi.fn()}
      />,
    );

    const roundSwitch = screen.getByRole('switch', {
      name: /Округлять переводы до целых/i,
    });
    expect(roundSwitch).toHaveAttribute('aria-checked', 'true');
    await user.click(roundSwitch);
    expect(onUpdateSettings).toHaveBeenCalledWith({ roundSettlements: false });

    const systemBtn = screen.getByRole('radio', { name: /Системная/i });
    const darkBtn = screen.getByRole('radio', { name: /Тёмная/i });
    expect(systemBtn).toHaveAttribute('aria-checked', 'true');
    expect(systemBtn).toHaveAttribute('data-state', 'on');
    expect(darkBtn).toHaveAttribute('aria-checked', 'false');
    expect(darkBtn).toHaveAttribute('data-state', 'off');

    await user.click(darkBtn);
    expect(onUpdateSettings).toHaveBeenCalledWith({ theme: 'dark' });
  });

  it('показывает пояснение о локальном режиме, когда Firebase не настроен', () => {
    render(
      <SettingsModal
        isOpen={true}
        onClose={vi.fn()}
        settings={DEFAULT_SETTINGS}
        onUpdateSettings={vi.fn()}
        isFirebaseEnabled={false}
        authUser={null}
        isOnline={true}
        syncStatus="local"
        onSignInGoogle={vi.fn()}
        onSignOut={vi.fn()}
      />,
    );

    expect(screen.getByText(/Локальный режим/i)).toBeInTheDocument();
    expect(screen.getByText(/данные хранятся на этом устройстве/i)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Войти через Google/i }),
    ).not.toBeInTheDocument();
  });

  it('показывает анонимный статус и кнопку входа через Google при настроенном Firebase', async () => {
    const user = userEvent.setup();
    const onSignInGoogle = vi.fn().mockResolvedValue(undefined);

    render(
      <SettingsModal
        isOpen={true}
        onClose={vi.fn()}
        settings={DEFAULT_SETTINGS}
        onUpdateSettings={vi.fn()}
        isFirebaseEnabled={true}
        authUser={{
          uid: 'anon-1',
          isAnonymous: true,
          displayName: null,
          email: null,
        }}
        isOnline={true}
        syncStatus="synced"
        onSignInGoogle={onSignInGoogle}
        onSignOut={vi.fn()}
      />,
    );

    expect(screen.getByText(/Анонимный режим/i)).toBeInTheDocument();
    const signInBtn = screen.getByRole('button', {
      name: /Войти через Google для переноса истории/i,
    });
    await user.click(signInBtn);
    expect(onSignInGoogle).toHaveBeenCalledTimes(1);
  });

  it('показывает профиль Google и кнопку «Выйти» для авторизованного пользователя', async () => {
    const user = userEvent.setup();
    const onSignOut = vi.fn().mockResolvedValue(undefined);

    render(
      <SettingsModal
        isOpen={true}
        onClose={vi.fn()}
        settings={DEFAULT_SETTINGS}
        onUpdateSettings={vi.fn()}
        isFirebaseEnabled={true}
        authUser={{
          uid: 'google-1',
          isAnonymous: false,
          displayName: 'Иван Рыбаков',
          email: 'ivan@example.com',
        }}
        isOnline={true}
        syncStatus="synced"
        onSignInGoogle={vi.fn()}
        onSignOut={onSignOut}
      />,
    );

    expect(screen.getByText('Иван Рыбаков')).toBeInTheDocument();
    expect(screen.getByText('ivan@example.com')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Выйти/i }));
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });
});
