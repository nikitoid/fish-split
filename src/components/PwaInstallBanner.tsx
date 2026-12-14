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
          'border-primary/25 bg-surface-1 px-3.5 py-2.5 text-foreground shadow-elevation-2',
          className,
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
              <Icon className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">Установить Fish&amp;Split</p>
              <p className="text-xs text-muted-foreground">
                Быстрый запуск с экрана и работа без интернета
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              type="button"
              onClick={() => void handleInstall()}
              disabled={isInstalling}
            >
              {mode === 'ios'
                ? 'Как установить'
                : isInstalling
                  ? 'Установка...'
                  : 'Установить'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onDismiss}
              aria-label="Скрыть предложение установки"
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </Card>
    </AnimatedCollapse>
  );
}
