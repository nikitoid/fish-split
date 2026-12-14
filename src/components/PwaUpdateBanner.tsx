import { useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { AnimatedCollapse } from '@/components/motion/MotionPrimitives';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export interface PwaUpdateBannerProps {
  needRefresh: boolean;
  onUpdate: () => Promise<void> | void;
  onDismiss: () => void;
  className?: string;
}

/** Non-obscuring inline banner prompting the user to activate a waiting Service Worker update. */
export function PwaUpdateBanner({
  needRefresh,
  onUpdate,
  onDismiss,
  className,
}: PwaUpdateBannerProps) {
  const [isUpdating, setIsUpdating] = useState(false);

  const handleUpdate = async () => {
    setIsUpdating(true);
    try {
      await onUpdate();
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <AnimatedCollapse isOpen={needRefresh}>
      <Card
        role="region"
        aria-label="Обновление приложения"
        className={cn(
          'border-primary/25 bg-surface-1 p-3.5 text-foreground shadow-elevation-2',
          className,
        )}
      >
        <div className="grid grid-cols-[auto_1fr_auto] items-start gap-x-3 gap-y-3 sm:flex sm:items-center sm:gap-3">
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
            <RefreshCw className="size-4" aria-hidden="true" />
          </span>

          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold leading-snug text-foreground">
              Доступна новая версия Fish&amp;Split
            </p>
            <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
              Нажмите «Обновить», чтобы применить изменения
            </p>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onDismiss}
            aria-label="Скрыть уведомление об обновлении"
            className="-mr-1.5 -mt-1.5 shrink-0 text-muted-foreground hover:text-foreground sm:order-4 sm:m-0"
          >
            <X className="size-4" aria-hidden="true" />
          </Button>

          <Button
            type="button"
            onClick={() => void handleUpdate()}
            disabled={isUpdating}
            className="col-span-3 w-full sm:order-3 sm:w-auto sm:shrink-0"
          >
            {isUpdating ? 'Обновление...' : 'Обновить'}
          </Button>
        </div>
      </Card>
    </AnimatedCollapse>
  );
}
