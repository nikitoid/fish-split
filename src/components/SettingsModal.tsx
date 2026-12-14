import { useRef, useState, type ChangeEvent } from 'react';
import {
  Cloud,
  Download,
  HardDrive,
  LogIn,
  LogOut,
  Monitor,
  Moon,
  RefreshCw,
  Smartphone,
  Sun,
  Upload,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { toast } from 'sonner';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { downloadJsonFile } from '@/lib/fileTransfer';
import { getInitials } from '@/lib/utils';
import { formatImportSuccessMessage, type ImportBackupResult } from '../storage/backup';
import type { AuthUserInfo } from '../sync/authService';
import type { AppSettings, SyncStatus, ThemeMode } from '../types';
import { BottomSheet } from './BottomSheet';

const THEME_OPTIONS: Array<{ value: ThemeMode; label: string; icon: typeof Monitor }> = [
  { value: 'system', label: 'Системная', icon: Monitor },
  { value: 'light', label: 'Светлая', icon: Sun },
  { value: 'dark', label: 'Тёмная', icon: Moon },
];

const SYNC_LABELS: Record<SyncStatus, string> = {
  local: 'Локально',
  pending: 'Ждёт сети',
  syncing: 'Синхронизация',
  synced: 'Синхронизировано',
  error: 'Ошибка связи',
};

export interface PwaSettingsProps {
  isInstalled: boolean;
  canNativeInstall: boolean;
  isIosInstallAvailable: boolean;
  needRefresh: boolean;
  isCheckingForUpdate: boolean;
  onInstall: () => Promise<void> | void;
  onOpenIosGuide: () => void;
  onUpdateApp: () => Promise<void> | void;
  onCheckForUpdates: () => Promise<void> | void;
}

export interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings;
  onUpdateSettings: (partial: Partial<AppSettings>) => Promise<void> | void;
  isFirebaseEnabled: boolean;
  authUser: AuthUserInfo | null;
  isOnline: boolean;
  syncStatus: SyncStatus;
  onSignInGoogle: () => Promise<unknown> | void;
  onSignOut: () => Promise<unknown> | void;
  tripsCount: number;
  onExportAll: () => Promise<{ filename: string; json: string; tripCount: number }>;
  onImportBackup: (rawText: string) => Promise<ImportBackupResult>;
  pwa?: PwaSettingsProps;
}

/** Application settings sheet/dialog: settlement rounding, theme switcher, backup, and cloud account controls. */
export function SettingsModal({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
  isFirebaseEnabled,
  authUser,
  isOnline,
  syncStatus,
  onSignInGoogle,
  onSignOut,
  tripsCount,
  onExportAll,
  onImportBackup,
  pwa,
}: SettingsModalProps) {
  const [isAuthBusy, setIsAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isBackupBusy, setIsBackupBusy] = useState(false);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [isPwaBusy, setIsPwaBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSignIn = async () => {
    setAuthError(null);
    setIsAuthBusy(true);
    try {
      await onSignInGoogle();
    } catch (error) {
      setAuthError(
        error instanceof Error ? error.message : 'Не удалось войти через Google',
      );
    } finally {
      setIsAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthError(null);
    setIsAuthBusy(true);
    try {
      await onSignOut();
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Не удалось выйти из аккаунта');
    } finally {
      setIsAuthBusy(false);
    }
  };

  const handleExportAll = async () => {
    if (tripsCount === 0) {
      toast.info('Нет вылазок для экспорта');
      return;
    }

    setBackupError(null);
    setIsBackupBusy(true);
    try {
      const { filename, json, tripCount } = await onExportAll();
      downloadJsonFile(json, filename);
      toast.success(`Экспортировано вылазок: ${tripCount}`);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Не удалось экспортировать данные';
      setBackupError(message);
      toast.error(message);
    } finally {
      setIsBackupBusy(false);
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setBackupError(null);
    setIsBackupBusy(true);
    try {
      const rawText = await file.text();
      const result = await onImportBackup(rawText);
      toast.success(formatImportSuccessMessage(result));
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Не удалось импортировать файл';
      setBackupError(message);
      toast.error(message);
    } finally {
      event.target.value = '';
      setIsBackupBusy(false);
    }
  };

  const isGoogleConnected = Boolean(isFirebaseEnabled && authUser && !authUser.isAnonymous);

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Настройки"
      description="Формат расчётов, тема оформления и облачная синхронизация"
    >
      <div className="flex flex-col gap-4">
        <section className="flex flex-col gap-2">
          <h3 className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
            Расчёты
          </h3>
          <div className="flex min-h-[44px] items-center justify-between gap-3 rounded-2xl border border-border bg-surface-2/60 px-3.5 py-3">
            <div className="flex flex-col gap-0.5">
              <Label htmlFor="round-settlements-switch" className="cursor-pointer font-semibold">
                Округлять переводы до целых (без копеек)
              </Label>
              <p className="text-xs text-muted-foreground">
                Внутренний учёт всегда ведётся точно до копейки.
              </p>
            </div>
            <Switch
              id="round-settlements-switch"
              checked={settings.roundSettlements}
              onCheckedChange={(checked) => void onUpdateSettings({ roundSettlements: checked })}
            />
          </div>
        </section>

        <Separator />

        <section className="flex flex-col gap-2">
          <h3 className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
            Тема оформления
          </h3>
          <ToggleGroup
            type="single"
            value={settings.theme}
            onValueChange={(value) => {
              if (value) {
                void onUpdateSettings({ theme: value as ThemeMode });
              }
            }}
            aria-label="Тема оформления"
            className="grid w-full grid-cols-3"
          >
            {THEME_OPTIONS.map((option) => {
              const Icon = option.icon;
              return (
                <ToggleGroupItem
                  key={option.value}
                  value={option.value}
                  className="min-w-0 gap-1.5 px-2"
                >
                  <Icon aria-hidden="true" />
                  <span className="truncate">{option.label}</span>
                </ToggleGroupItem>
              );
            })}
          </ToggleGroup>
        </section>

        <Separator />

        <section className="flex flex-col gap-2">
          <h3 className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
            Аккаунт и синхронизация
          </h3>

          {!isFirebaseEnabled ? (
            <div className="flex flex-col gap-2 rounded-2xl border border-border bg-surface-2/60 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
                  <HardDrive className="size-4 text-primary" aria-hidden="true" />
                  Локальный режим
                </span>
                <Badge variant="secondary">Без облака</Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Облачная синхронизация Firebase не настроена — все данные хранятся на этом
                устройстве и работают офлайн.
              </p>
            </div>
          ) : isGoogleConnected && authUser ? (
            <div className="flex flex-col gap-3 rounded-2xl border border-primary/35 bg-primary/8 p-3.5">
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <Avatar className="size-9 shrink-0" aria-hidden="true">
                    <AvatarFallback className="bg-primary/16 text-xs font-bold text-primary">
                      {getInitials(authUser.displayName ?? authUser.email ?? 'G')}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-foreground">
                      {authUser.displayName ?? 'Профиль Google'}
                    </p>
                    {authUser.email ? (
                      <p className="truncate text-xs text-muted-foreground">{authUser.email}</p>
                    ) : null}
                  </div>
                </div>
                <Badge variant="teal" className="shrink-0">
                  Google подключён
                </Badge>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => void handleSignOut()}
                disabled={isAuthBusy}
                className="w-full"
              >
                <LogOut data-icon="inline-start" aria-hidden="true" />
                <span>{isAuthBusy ? 'Выходим...' : 'Выйти'}</span>
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface-2/60 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
                  <Cloud className="size-4 text-primary" aria-hidden="true" />
                  Анонимный режим
                </span>
                <Badge variant="amber">Только это устройство</Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Привяжите Google-аккаунт, чтобы перенести историю вылазок между телефоном и ПК.
              </p>
              <Button
                type="button"
                onClick={() => void handleSignIn()}
                disabled={isAuthBusy || !isOnline}
                className="w-full whitespace-normal text-center"
              >
                <LogIn data-icon="inline-start" aria-hidden="true" />
                <span>
                  {isAuthBusy ? 'Подключение...' : 'Войти через Google для переноса истории'}
                </span>
              </Button>
            </div>
          )}

          {authError ? (
            <p role="alert" className="text-xs font-medium text-destructive">
              {authError}
            </p>
          ) : null}
        </section>

        <Separator />

        <section className="flex flex-col gap-2">
          <h3 className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
            Резервная копия и перенос
          </h3>
          <div className="flex flex-col gap-2.5 rounded-2xl border border-border bg-surface-2/60 p-3.5">
            <p className="text-xs text-muted-foreground">
              Сохраните все вылазки в JSON-файл или восстановите из резервной копии (одной или
              всех вылазок).
            </p>
            <div className="flex flex-col gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => void handleExportAll()}
                disabled={isBackupBusy}
                className="w-full"
              >
                <Download data-icon="inline-start" aria-hidden="true" />
                <span>Экспортировать все вылазки</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
                disabled={isBackupBusy}
                className="w-full"
              >
                <Upload data-icon="inline-start" aria-hidden="true" />
                <span>Импортировать из JSON</span>
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                aria-label="Выбрать JSON-файл резервной копии"
                className="hidden"
                onChange={(event) => void handleFileChange(event)}
              />
            </div>
          </div>

          {backupError ? (
            <p role="alert" className="text-xs font-medium text-destructive">
              {backupError}
            </p>
          ) : null}
        </section>

        <Separator />

        {pwa ? (
          <>
            <section className="flex flex-col gap-2">
              <h3 className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
                Приложение
              </h3>
              <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface-2/60 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
                    <Smartphone className="size-4 text-primary" aria-hidden="true" />
                    {pwa.isInstalled ? 'Установлено как приложение' : 'Открыто в браузере'}
                  </span>
                  <Badge variant={pwa.isInstalled ? 'teal' : 'secondary'}>
                    {pwa.isInstalled ? 'PWA' : 'Веб-версия'}
                  </Badge>
                </div>

                <div className="flex flex-col gap-2">
                  {!pwa.isInstalled && pwa.canNativeInstall ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setIsPwaBusy(true);
                        void Promise.resolve(pwa.onInstall()).finally(() => setIsPwaBusy(false));
                      }}
                      disabled={isPwaBusy}
                      className="w-full"
                    >
                      <Download data-icon="inline-start" aria-hidden="true" />
                      <span>Установить приложение</span>
                    </Button>
                  ) : null}

                  {!pwa.isInstalled && !pwa.canNativeInstall && pwa.isIosInstallAvailable ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={pwa.onOpenIosGuide}
                      className="w-full"
                    >
                      <Smartphone data-icon="inline-start" aria-hidden="true" />
                      <span>Как установить на iPhone/iPad</span>
                    </Button>
                  ) : null}

                  {pwa.needRefresh ? (
                    <Button
                      type="button"
                      onClick={() => {
                        setIsPwaBusy(true);
                        void Promise.resolve(pwa.onUpdateApp()).finally(() => setIsPwaBusy(false));
                      }}
                      disabled={isPwaBusy}
                      className="w-full"
                    >
                      <RefreshCw data-icon="inline-start" aria-hidden="true" />
                      <span>{isPwaBusy ? 'Обновление...' : 'Обновить до новой версии'}</span>
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => void pwa.onCheckForUpdates()}
                      disabled={!isOnline || pwa.isCheckingForUpdate}
                      className="w-full"
                    >
                      <RefreshCw
                        data-icon="inline-start"
                        aria-hidden="true"
                        className={pwa.isCheckingForUpdate ? 'animate-spin' : undefined}
                      />
                      <span>
                        {pwa.isCheckingForUpdate ? 'Проверяем...' : 'Проверить обновления'}
                      </span>
                    </Button>
                  )}
                </div>
              </div>
            </section>

            <Separator />
          </>
        ) : null}

        <footer className="flex items-center justify-between text-xs text-muted-foreground">
          <span>Fish&amp;Split v0.1.0</span>
          <span className="inline-flex items-center gap-1.5">
            {isOnline ? (
              <Wifi className="size-3.5 text-primary" aria-hidden="true" />
            ) : (
              <WifiOff className="size-3.5 text-accent-foreground" aria-hidden="true" />
            )}
            <span>
              {isOnline ? 'В сети' : 'Офлайн'} · {SYNC_LABELS[syncStatus]}
            </span>
          </span>
        </footer>
      </div>
    </BottomSheet>
  );
}
