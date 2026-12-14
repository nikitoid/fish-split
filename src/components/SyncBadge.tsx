import { AlertCircle, CheckCircle2, CloudOff, HardDrive, RefreshCw } from 'lucide-react';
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
  let statusClasses =
    'bg-muted text-slate-700 border-border dark:text-slate-300';
  let icon = <HardDrive className="h-4 w-4 shrink-0" aria-hidden="true" />;

  if (status === 'pending') {
    label = pendingCount > 0 ? `Ждёт сети (${pendingCount})` : 'Ждёт сети';
    statusClasses =
      'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800 dark:hover:bg-amber-900/60';
    icon = <CloudOff className="h-4 w-4 shrink-0" aria-hidden="true" />;
  } else if (status === 'syncing') {
    label = 'Синхронизация...';
    statusClasses =
      'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800';
    icon = <RefreshCw className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />;
  } else if (status === 'synced') {
    label = 'Синхронизировано';
    statusClasses =
      'bg-teal-50 text-teal-800 border-teal-200 hover:bg-teal-100 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800 dark:hover:bg-teal-900/60';
    icon = <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />;
  } else if (status === 'error') {
    label = 'Ошибка связи';
    statusClasses =
      'bg-red-50 text-red-700 border-red-200 hover:bg-red-100 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800 dark:hover:bg-red-900/60';
    icon = <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />;
  }

  return (
    <Button
      type="button"
      variant="outline"
      onClick={isActionDisabled ? undefined : onSyncClick}
      disabled={isActionDisabled}
      aria-label={`Статус синхронизации: ${label}`}
      title={
        isActionDisabled
          ? label
          : `${label} — нажмите для синхронизации`
      }
      className={cn(
        'h-auto gap-1.5 px-3 py-1.5 text-xs font-medium disabled:opacity-90',
        statusClasses,
      )}
    >
      {icon}
      <span className="whitespace-nowrap">{label}</span>
    </Button>
  );
}
