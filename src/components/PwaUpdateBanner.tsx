import { useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { AnimatedCollapse } from '@/components/motion/MotionPrimitives';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { usePwaUpdate } from '../hooks/usePwaUpdate';

export interface PwaUpdateBannerProps {
  needRefresh?: boolean;
  onUpdate?: () => Promise<void> | void;
  onDismiss?: () => void;
  className?: string;
}

/** Non-obscuring inline banner prompting the user to activate a waiting Service Worker update. */
export function PwaUpdateBanner({
  needRefresh: needRefreshProp,
  onUpdate,
  onDismiss,
  className,
}: PwaUpdateBannerProps) {
  const pwaUpdate = usePwaUpdate();
  const [isUpdating, setIsUpdating] = useState(false);

  const isRefreshAvailable = needRefreshProp ?? pwaUpdate.needRefresh;

  const handleUpdate = async () => {
    setIsUpdating(true);
    try {
      await (onUpdate ? onUpdate() : pwaUpdate.updateServiceWorker());
    } finally {
      setIsUpdating(false);
    }
  };

  const handleDismiss = () => {
    if (onDismiss) {
      onDismiss();
      return;
    }
    pwaUpdate.dismissUpdate();
  };

  return (
    <AnimatedCollapse isOpen={isRefreshAvailable}>
      <Card
        role="region"
        aria-label="Обновление приложения"
        className={cn(
          'border-primary/25 bg-surface-1 px-3.5 py-2.5 text-foreground shadow-elevation-2',
          className,
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
              <RefreshCw className="size-4" aria-hidden="true" />
            </span>
            <p className="text-sm font-semibold text-foreground">
              Доступна новая версия Fish&amp;Split
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              type="button"
              onClick={() => void handleUpdate()}
              disabled={isUpdating}
            >
              {isUpdating ? 'Обновление...' : 'Обновить'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleDismiss}
              aria-label="Скрыть уведомление об обновлении"
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </Card>
    </AnimatedCollapse>
  );
}
