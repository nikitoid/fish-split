import { AlertCircle, CheckCircle2, CloudOff, HardDrive, RefreshCw } from 'lucide-react';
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
  let classes =
    'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  let icon = <HardDrive className="h-4 w-4 shrink-0" aria-hidden="true" />;

  if (status === 'pending') {
    label = pendingCount > 0 ? `Ждёт сети (${pendingCount})` : 'Ждёт сети';
    classes =
      'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800 dark:hover:bg-amber-900/60';
    icon = <CloudOff className="h-4 w-4 shrink-0" aria-hidden="true" />;
  } else if (status === 'syncing') {
    label = 'Синхронизация...';
    classes =
      'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800';
    icon = <RefreshCw className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />;
  } else if (status === 'synced') {
    label = 'Синхронизировано';
    classes =
      'bg-teal-50 text-teal-800 border-teal-200 hover:bg-teal-100 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800 dark:hover:bg-teal-900/60';
    icon = <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />;
  } else if (status === 'error') {
    label = 'Ошибка связи';
    classes =
      'bg-red-50 text-red-700 border-red-200 hover:bg-red-100 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800 dark:hover:bg-red-900/60';
    icon = <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />;
  }

  return (
    <button
      type="button"
      onClick={isActionDisabled ? undefined : onSyncClick}
      disabled={isActionDisabled}
      aria-label={`Статус синхронизации: ${label}`}
      title={
        isActionDisabled
          ? label
          : `${label} — нажмите для синхронизации`
      }
      className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 dark:focus-visible:ring-teal-400 dark:focus-visible:ring-offset-slate-900 ${
        isActionDisabled ? 'cursor-default opacity-90' : 'cursor-pointer'
      } ${classes}`}
    >
      {icon}
      <span className="whitespace-nowrap">{label}</span>
    </button>
  );
}
