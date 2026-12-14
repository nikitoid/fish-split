import { useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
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
  if (!isRefreshAvailable) {
    return null;
  }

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
    <Card
      role="region"
      aria-label="Обновление приложения"
      className={cn(
        'border-teal-300 bg-teal-50/95 px-3.5 py-2.5 text-foreground shadow-sm dark:border-teal-800 dark:bg-teal-950/70',
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-700 text-white dark:bg-teal-600">
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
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
            className="min-h-[44px]"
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
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </Card>
  );
}
