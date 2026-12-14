import { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { AnimatedCollapse } from '@/components/motion/MotionPrimitives';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export interface PwaInstallBannerProps {
  isOpen: boolean;
  mode: 'native' | 'ios';
  onInstall: () => Promise<void> | void;
  onDismiss: () => void;
  className?: string;
}

/** Dismissible inline banner inviting the user to install Fish&Split as a PWA. */
export function PwaInstallBanner({
  isOpen,
  mode,
  onInstall,
  onDismiss,
  className,
}: PwaInstallBannerProps) {
  const [isInstalling, setIsInstalling] = useState(false);
  const Icon = mode === 'ios' ? Smartphone : Download;

  const handleInstall = async () => {
    if (mode === 'ios') {
      await onInstall();
      return;
    }

    setIsInstalling(true);
    try {
      await onInstall();
    } finally {
      setIsInstalling(false);
    }
  };

  return (
    <AnimatedCollapse isOpen={isOpen}>
      <Card
        role="region"
        aria-label="Установка приложения"
        className={cn(
          'border-primary/25 bg-surface-1 p-3.5 text-foreground shadow-elevation-2',
          className,
        )}
      >
        <div className="grid grid-cols-[auto_1fr_auto] items-start gap-x-3 gap-y-3 sm:flex sm:items-center sm:gap-3">
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
            <Icon className="size-4" aria-hidden="true" />
          </span>

          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold leading-snug text-foreground">
              Установить Fish&amp;Split
            </p>
            <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
              Быстрый запуск с экрана и работа без интернета
            </p>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onDismiss}
            aria-label="Скрыть предложение установки"
            className="-mr-1.5 -mt-1.5 shrink-0 text-muted-foreground hover:text-foreground sm:order-4 sm:m-0"
          >
            <X className="size-4" aria-hidden="true" />
          </Button>

          <Button
            type="button"
            onClick={() => void handleInstall()}
            disabled={isInstalling}
            className="col-span-3 w-full sm:order-3 sm:w-auto sm:shrink-0"
          >
            {mode === 'ios'
              ? 'Как установить'
              : isInstalling
                ? 'Установка...'
                : 'Установить'}
          </Button>
        </div>
      </Card>
    </AnimatedCollapse>
  );
}
