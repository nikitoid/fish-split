import { AlertCircle, CheckCircle2, CloudOff, HardDrive, RefreshCw } from 'lucide-react';
import { badgeVariants } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { SyncStatus } from '../types';

export interface SyncBadgeProps {
  status: SyncStatus;
  pendingCount?: number;
  onSyncClick?: () => void;
  disabled?: boolean;
  compactOnMobile?: boolean;
}

/** Interactive status badge displaying Local-First / cloud synchronization state. */
export function SyncBadge({
  status,
  pendingCount = 0,
  onSyncClick,
  disabled = false,
  compactOnMobile = false,
}: SyncBadgeProps) {
  const isActionDisabled =
    disabled || !onSyncClick || status === 'local' || status === 'syncing';

  let label = 'Локально';
  let badgeVariant: 'secondary' | 'amber' | 'teal' | 'destructive' = 'secondary';
  let hoverClass = '';
  let iconName: 'local' | 'pending' | 'syncing' | 'synced' | 'error' = 'local';

  if (status === 'pending') {
    label = pendingCount > 0 ? `Ждёт сети (${pendingCount})` : 'Ждёт сети';
    badgeVariant = 'amber';
    hoverClass = isActionDisabled ? '' : 'hover:bg-accent/80';
    iconName = 'pending';
  } else if (status === 'syncing') {
    label = 'Синхронизация...';
    badgeVariant = 'teal';
    iconName = 'syncing';
  } else if (status === 'synced') {
    label = 'Синхронизировано';
    badgeVariant = 'teal';
    hoverClass = isActionDisabled ? '' : 'hover:bg-primary/18';
    iconName = 'synced';
  } else if (status === 'error') {
    label = 'Ошибка связи';
    badgeVariant = 'destructive';
    hoverClass = isActionDisabled ? '' : 'hover:bg-destructive/18';
    iconName = 'error';
  }

  const iconClassName = cn(
    compactOnMobile ? 'size-4 sm:size-3.5 sm:-ml-0.5' : 'size-3.5',
    iconName === 'syncing' && 'animate-spin',
  );
  const iconDataProp = compactOnMobile ? undefined : 'inline-start';

  let icon = <HardDrive data-icon={iconDataProp} className={iconClassName} aria-hidden="true" />;
  if (iconName === 'pending') {
    icon = <CloudOff data-icon={iconDataProp} className={iconClassName} aria-hidden="true" />;
  } else if (iconName === 'syncing') {
    icon = <RefreshCw data-icon={iconDataProp} className={iconClassName} aria-hidden="true" />;
  } else if (iconName === 'synced') {
    icon = <CheckCircle2 data-icon={iconDataProp} className={iconClassName} aria-hidden="true" />;
  } else if (iconName === 'error') {
    icon = <AlertCircle data-icon={iconDataProp} className={iconClassName} aria-hidden="true" />;
  }

  const compactPendingBadge =
    compactOnMobile && status === 'pending' && pendingCount > 0
      ? pendingCount > 9
        ? '9+'
        : String(pendingCount)
      : null;

  return (
    <Button
      type="button"
      variant="ghost"
      onClick={isActionDisabled ? undefined : onSyncClick}
      disabled={isActionDisabled}
      aria-label={`Статус синхронизации: ${label}`}
      title={
        isActionDisabled
          ? label
          : `${label} — нажмите для синхронизации`
      }
      className={cn(
        badgeVariants({ variant: badgeVariant }),
        compactOnMobile
          ? 'relative size-11 gap-0 rounded-full p-0 text-xs font-semibold disabled:opacity-90 sm:h-auto sm:w-auto sm:min-h-[36px] sm:gap-1.5 sm:px-3 sm:py-1.5'
          : 'min-h-[44px] sm:min-h-[36px] gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold disabled:opacity-90',
        hoverClass,
      )}
    >
      {icon}
      <span
        className={cn(
          compactOnMobile ? 'sr-only sm:not-sr-only sm:whitespace-nowrap' : 'whitespace-nowrap',
        )}
      >
        {label}
      </span>
      {compactPendingBadge && (
        <span
          aria-hidden="true"
          className="absolute -right-0.5 -top-0.5 inline-flex min-w-4 items-center justify-center rounded-full bg-secondary px-1 text-[10px] font-bold leading-4 text-secondary-foreground ring-2 ring-surface-1 sm:hidden"
        >
          {compactPendingBadge}
        </span>
      )}
    </Button>
  );
}
