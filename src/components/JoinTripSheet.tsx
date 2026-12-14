import { useEffect, useId, useState, type FormEvent } from 'react';
import { CloudOff, Link2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { JoinTripResult } from '../sync/syncEngine';
import { BottomSheet } from './BottomSheet';

export interface JoinTripSheetProps {
  isOpen: boolean;
  onClose: () => void;
  isFirebaseEnabled: boolean;
  initialCode?: string;
  onJoinTrip: (code: string) => Promise<JoinTripResult>;
}

const JOIN_CODE_PATTERN = /^[A-Z0-9]{6}$/;

/** Bottom sheet form for joining a shared fishing trip via 6-character code. */
export function JoinTripSheet({
  isOpen,
  onClose,
  isFirebaseEnabled,
  initialCode = '',
  onJoinTrip,
}: JoinTripSheetProps) {
  const formId = useId();
  const codeInputId = useId();
  const [code, setCode] = useState(initialCode);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setCode(initialCode.toUpperCase().replace(/\s+/g, ''));
      setError(null);
      setIsSubmitting(false);
    }
  }, [isOpen, initialCode]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const normalized = code.trim().toUpperCase().replace(/\s+/g, '');

    if (!JOIN_CODE_PATTERN.test(normalized)) {
      setError('Введите 6-значный код из букв и цифр');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      await onJoinTrip(normalized);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось подключиться к поездке. Проверьте код и связь.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Присоединиться по коду"
      description="Введите 6-значный код, которым поделился организатор поездки"
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={onClose}>
            Отмена
          </Button>
          <Button type="submit" form={formId} disabled={isSubmitting}>
            {isSubmitting ? 'Подключаемся...' : 'Подключиться'}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="flex flex-col gap-4">
        {!isFirebaseEnabled ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-secondary/35 bg-accent px-3.5 py-2.5 text-xs text-accent-foreground">
            <CloudOff className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              Приложение работает в локальном режиме без Firebase. Для совместного доступа по коду настройте облачную синхронизацию.
            </span>
          </div>
        ) : null}

        <div className="flex flex-col gap-1.5">
          <Label htmlFor={codeInputId}>Код поездки</Label>
          <div className="relative">
            <Link2
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id={codeInputId}
              type="text"
              inputMode="text"
              autoComplete="off"
              autoCapitalize="characters"
              maxLength={6}
              value={code}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase().replace(/\s+/g, ''));
                if (error) setError(null);
              }}
              placeholder="AB12CD"
              className="pl-10 font-mono tracking-widest uppercase"
            />
          </div>
        </div>

        {error ? (
          <p
            role="alert"
            className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm font-medium text-destructive"
          >
            {error}
          </p>
        ) : null}
      </form>
    </BottomSheet>
  );
}
