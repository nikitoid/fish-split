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
}

/** Interactive status badge displaying Local-First / cloud synchronization state. */
export function SyncBadge({
  status,
  pendingCount = 0,
  onSyncClick,
  disabled = false,
}: SyncBadgeProps) {
  const isActionDisabled =
    disabled || !onSyncClick || status === 'local' || status === 'syncing';

  let label = 'Локально';
  let badgeVariant: 'secondary' | 'amber' | 'teal' | 'destructive' = 'secondary';
  let hoverClass = '';
  let icon = <HardDrive data-icon="inline-start" className="size-3.5" aria-hidden="true" />;

  if (status === 'pending') {
    label = pendingCount > 0 ? `Ждёт сети (${pendingCount})` : 'Ждёт сети';
    badgeVariant = 'amber';
    hoverClass = isActionDisabled ? '' : 'hover:bg-accent/80';
    icon = <CloudOff data-icon="inline-start" className="size-3.5" aria-hidden="true" />;
  } else if (status === 'syncing') {
    label = 'Синхронизация...';
    badgeVariant = 'teal';
    icon = (
      <RefreshCw
        data-icon="inline-start"
        className="size-3.5 animate-spin"
        aria-hidden="true"
      />
    );
  } else if (status === 'synced') {
    label = 'Синхронизировано';
    badgeVariant = 'teal';
    hoverClass = isActionDisabled ? '' : 'hover:bg-primary/18';
    icon = <CheckCircle2 data-icon="inline-start" className="size-3.5" aria-hidden="true" />;
  } else if (status === 'error') {
    label = 'Ошибка связи';
    badgeVariant = 'destructive';
    hoverClass = isActionDisabled ? '' : 'hover:bg-destructive/18';
    icon = <AlertCircle data-icon="inline-start" className="size-3.5" aria-hidden="true" />;
  }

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
        'min-h-[44px] sm:min-h-[36px] gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold disabled:opacity-90',
        hoverClass,
      )}
    >
      {icon}
      <span className="whitespace-nowrap">{label}</span>
    </Button>
  );
}
