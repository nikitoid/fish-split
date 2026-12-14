import { ArrowLeft, Fish, Settings } from 'lucide-react';
import type { SyncStatus } from '../types';
import { SyncBadge } from './SyncBadge';

export interface HeaderProps {
  title?: string;
  showBack?: boolean;
  onBack?: () => void;
  syncStatus: SyncStatus;
  pendingCount: number;
  onSyncClick?: () => void;
  onOpenSettings: () => void;
}

/** Top sticky navigation bar with brand/back navigation, sync status badge, and settings trigger. */
export function Header({
  title,
  showBack = false,
  onBack,
  syncStatus,
  pendingCount,
  onSyncClick,
  onOpenSettings,
}: HeaderProps) {
  const headingText = title?.trim() || 'Fish&Split';

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm pt-[env(safe-area-inset-top)] dark:border-slate-800 dark:bg-slate-900/95">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3 py-2 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          {showBack && onBack ? (
            <button
              type="button"
              onClick={onBack}
              aria-label="Назад к списку поездок"
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 transition-colors duration-150 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>
          ) : (
            <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-amber-400">
              <Fish className="h-6 w-6" aria-hidden="true" />
            </div>
          )}

          <h1 className="truncate text-lg font-bold tracking-tight text-slate-900 sm:text-xl dark:text-slate-50">
            {headingText}
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <SyncBadge
            status={syncStatus}
            pendingCount={pendingCount}
            onSyncClick={onSyncClick}
          />
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Настройки"
            className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition-colors duration-150 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Settings className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}
