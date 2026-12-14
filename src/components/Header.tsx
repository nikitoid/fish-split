import { ArrowLeft, Fish, Settings } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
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
    <header className="sticky top-0 z-30 border-b border-border/80 bg-surface-1/80 backdrop-blur-md pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3 py-2 sm:px-4">
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-2.5">
          {showBack && onBack ? (
            <Button
              type="button"
              variant="secondary"
              size="icon"
              onClick={onBack}
              aria-label="Назад к списку поездок"
              className="shrink-0"
            >
              <ArrowLeft className="size-5" aria-hidden="true" />
            </Button>
          ) : (
            <div className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-primary/80 text-primary-foreground shadow-elevation-2 ring-1 ring-inset ring-white/15">
              <Fish className="size-6" aria-hidden="true" />
            </div>
          )}

          <h1
            title={headingText}
            className={cn(
              'min-w-0 truncate font-bold tracking-tight text-foreground sm:text-xl',
              showBack ? 'text-base' : 'text-lg',
            )}
          >
            {headingText}
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <SyncBadge
            status={syncStatus}
            pendingCount={pendingCount}
            onSyncClick={onSyncClick}
            compactOnMobile={showBack}
          />
          <Button
            type="button"
            variant="secondary"
            size="icon"
            onClick={onOpenSettings}
            aria-label="Настройки"
          >
            <Settings className="size-5" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </header>
  );
}
