import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SettingsModal } from '../../components/SettingsModal';
import * as fileTransferModule from '../../lib/fileTransfer';
import type { AppSettings } from '../../types';

const DEFAULT_SETTINGS: AppSettings = {
  roundSettlements: true,
  theme: 'system',
};

const DEFAULT_BACKUP_PROPS = {
  tripsCount: 2,
  onExportAll: vi.fn().mockResolvedValue({
    filename: 'fishsplit-backup-2026-08-12.json',
    json: '{"format":"fishsplit-backup","version":1,"scope":"all","trips":[]}',
    tripCount: 2,
  }),
  onImportBackup: vi.fn().mockResolvedValue({
    scope: 'all' as const,
    addedTrips: 1,
    mergedTrips: 0,
    totalTrips: 1,
    importedFriendsCount: 2,
    settingsApplied: false,
  }),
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

  afterEach(() => {
    vi.restoreAllMocks();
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
        {...DEFAULT_BACKUP_PROPS}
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
        {...DEFAULT_BACKUP_PROPS}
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
        {...DEFAULT_BACKUP_PROPS}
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
        {...DEFAULT_BACKUP_PROPS}
      />,
    );

    expect(screen.getByText('Иван Рыбаков')).toBeInTheDocument();
    expect(screen.getByText('ivan@example.com')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Выйти/i }));
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });

  it('экспортирует все вылазки и импортирует JSON-файл в разделе резервного копирования', async () => {
    const user = userEvent.setup();
    const downloadSpy = vi.spyOn(fileTransferModule, 'downloadJsonFile').mockImplementation(() => {});
    const onExportAll = vi.fn().mockResolvedValue({
      filename: 'fishsplit-backup-2026-08-12.json',
      json: '{"format":"fishsplit-backup","version":1,"scope":"all","trips":[]}',
      tripCount: 2,
    });
    const onImportBackup = vi.fn().mockResolvedValue({
      scope: 'all' as const,
      addedTrips: 1,
      mergedTrips: 0,
      totalTrips: 1,
      importedFriendsCount: 0,
      settingsApplied: false,
    });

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
        tripsCount={2}
        onExportAll={onExportAll}
        onImportBackup={onImportBackup}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Экспортировать все вылазки/i }));

    await waitFor(() => {
      expect(onExportAll).toHaveBeenCalledTimes(1);
    });
    expect(downloadSpy).toHaveBeenCalledWith(
      '{"format":"fishsplit-backup","version":1,"scope":"all","trips":[]}',
      'fishsplit-backup-2026-08-12.json',
    );

    const fileInput = screen.getByLabelText(/Выбрать JSON-файл резервной копии/i);
    const jsonFile = new File(['{"test":true}'], 'backup.json', { type: 'application/json' });
    await user.upload(fileInput, jsonFile);

    await waitFor(() => {
      expect(onImportBackup).toHaveBeenCalledWith('{"test":true}');
    });
  });

  it('отображает секцию Приложение: установку в веб-версии и iOS-инструкцию', async () => {
    const user = userEvent.setup();
    const onInstall = vi.fn().mockResolvedValue(undefined);
    const onOpenIosGuide = vi.fn();
    const onCheckForUpdates = vi.fn().mockResolvedValue(undefined);

    const { rerender } = render(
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
        {...DEFAULT_BACKUP_PROPS}
        pwa={{
          isInstalled: false,
          canNativeInstall: true,
          isIosInstallAvailable: false,
          needRefresh: false,
          isCheckingForUpdate: false,
          onInstall,
          onOpenIosGuide,
          onUpdateApp: vi.fn(),
          onCheckForUpdates,
        }}
      />,
    );

    expect(screen.getByText('Открыто в браузере')).toBeInTheDocument();
    expect(screen.getByText('Веб-версия')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Установить приложение/i }));
    expect(onInstall).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: /Проверить обновления/i }));
    expect(onCheckForUpdates).toHaveBeenCalledTimes(1);

    rerender(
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
        {...DEFAULT_BACKUP_PROPS}
        pwa={{
          isInstalled: false,
          canNativeInstall: false,
          isIosInstallAvailable: true,
          needRefresh: false,
          isCheckingForUpdate: false,
          onInstall,
          onOpenIosGuide,
          onUpdateApp: vi.fn(),
          onCheckForUpdates,
        }}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Как установить на iPhone\/iPad/i }));
    expect(onOpenIosGuide).toHaveBeenCalledTimes(1);
  });

  it('отображает статус PWA и кнопку обновления при наличии новой версии', async () => {
    const user = userEvent.setup();
    const onUpdateApp = vi.fn().mockResolvedValue(undefined);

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
        {...DEFAULT_BACKUP_PROPS}
        pwa={{
          isInstalled: true,
          canNativeInstall: false,
          isIosInstallAvailable: false,
          needRefresh: true,
          isCheckingForUpdate: false,
          onInstall: vi.fn(),
          onOpenIosGuide: vi.fn(),
          onUpdateApp,
          onCheckForUpdates: vi.fn(),
        }}
      />,
    );

    expect(screen.getByText('Установлено как приложение')).toBeInTheDocument();
    expect(screen.getByText('PWA')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Установить приложение/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Обновить до новой версии/i }));
    expect(onUpdateApp).toHaveBeenCalledTimes(1);
  });
});
