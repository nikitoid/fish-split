import { ArrowLeft, Fish, Settings } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
    <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur-sm pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3 py-2 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          {showBack && onBack ? (
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={onBack}
              aria-label="Назад к списку поездок"
              className="shrink-0 bg-muted/60"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </Button>
          ) : (
            <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-amber-400">
              <Fish className="h-6 w-6" aria-hidden="true" />
            </div>
          )}

          <h1 className="truncate text-lg font-bold tracking-tight text-foreground sm:text-xl">
            {headingText}
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <SyncBadge
            status={syncStatus}
            pendingCount={pendingCount}
            onSyncClick={onSyncClick}
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={onOpenSettings}
            aria-label="Настройки"
          >
            <Settings className="h-5 w-5" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </header>
  );
}
