import { useState } from 'react';
import { Cloud, HardDrive, LogIn, LogOut, Monitor, Moon, Sun, Wifi, WifiOff } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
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
}

/** Application settings sheet/dialog: settlement rounding, theme switcher, and cloud account controls. */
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
}: SettingsModalProps) {
  const [isAuthBusy, setIsAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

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

  const isGoogleConnected = Boolean(isFirebaseEnabled && authUser && !authUser.isAnonymous);

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Настройки"
      description="Формат расчётов, тема оформления и облачная синхронизация"
    >
      <div className="space-y-5">
        <section className="space-y-2">
          <h3 className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
            Расчёты
          </h3>
          <div className="flex min-h-[44px] items-center justify-between gap-3 rounded-xl border border-border bg-muted/50 px-3.5 py-3">
            <div className="space-y-0.5">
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

        <section className="space-y-2">
          <h3 className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
            Тема оформления
          </h3>
          <div className="grid grid-cols-3 gap-2">
            {THEME_OPTIONS.map((option) => {
              const Icon = option.icon;
              const isSelected = settings.theme === option.value;
              return (
                <Button
                  key={option.value}
                  type="button"
                  variant={isSelected ? 'default' : 'outline'}
                  onClick={() => void onUpdateSettings({ theme: option.value })}
                  aria-pressed={isSelected}
                  className="px-2"
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{option.label}</span>
                </Button>
              );
            })}
          </div>
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
            Аккаунт и синхронизация
          </h3>

          {!isFirebaseEnabled ? (
            <div className="space-y-2 rounded-xl border border-border bg-muted/50 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
                  <HardDrive
                    className="h-4 w-4 text-teal-700 dark:text-teal-400"
                    aria-hidden="true"
                  />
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
            <div className="space-y-3 rounded-xl border border-teal-200 bg-teal-50/60 p-3.5 dark:border-teal-800 dark:bg-teal-950/35">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-foreground">
                    {authUser.displayName ?? 'Профиль Google'}
                  </p>
                  {authUser.email ? (
                    <p className="truncate text-xs text-muted-foreground">{authUser.email}</p>
                  ) : null}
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
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>{isAuthBusy ? 'Выходим...' : 'Выйти'}</span>
              </Button>
            </div>
          ) : (
            <div className="space-y-3 rounded-xl border border-border bg-muted/50 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
                  <Cloud
                    className="h-4 w-4 text-teal-700 dark:text-teal-400"
                    aria-hidden="true"
                  />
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
                <LogIn className="h-4 w-4" aria-hidden="true" />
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

        <footer className="flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
          <span>Fish&amp;Split v0.1.0</span>
          <span className="inline-flex items-center gap-1.5">
            {isOnline ? (
              <Wifi className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
            ) : (
              <WifiOff className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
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
