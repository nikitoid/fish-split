import { Share, SquarePlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BottomSheet } from './BottomSheet';

export interface IosInstallSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

/** Two-step installation guide for iOS/iPadOS Safari users. */
export function IosInstallSheet({ isOpen, onClose }: IosInstallSheetProps) {
  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Установка на iPhone и iPad"
      description="Добавьте Fish&Split на экран «Домой» для быстрого запуска и работы офлайн"
      footer={
        <Button type="button" onClick={onClose} className="w-full sm:w-auto">
          Понятно
        </Button>
      }
    >
      <ol className="flex flex-col gap-3 rounded-2xl border border-border bg-surface-2/60 p-3.5">
        <li className="flex items-start gap-3">
          <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
            <Share className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">1. Откройте меню «Поделиться»</p>
            <p className="text-xs text-muted-foreground">
              Нажмите кнопку <strong>«Поделиться»</strong> в панели браузера Safari.
            </p>
          </div>
        </li>
        <li className="flex items-start gap-3">
          <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
            <SquarePlus className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">2. Добавьте на экран</p>
            <p className="text-xs text-muted-foreground">
              Прокрутите список вниз, выберите <strong>«На экран „Домой“»</strong> и нажмите{' '}
              <strong>«Добавить»</strong>.
            </p>
          </div>
        </li>
      </ol>
    </BottomSheet>
  );
}
