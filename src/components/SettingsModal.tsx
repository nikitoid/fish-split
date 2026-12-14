import { useState } from 'react';
import { Cloud, HardDrive, LogIn, LogOut, Monitor, Moon, Sun, Wifi, WifiOff } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { getInitials } from '@/lib/utils';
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
