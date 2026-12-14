import { useEffect, useId, useState, type FormEvent } from 'react';
import { CloudOff, Link2 } from 'lucide-react';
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
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {!isFirebaseEnabled ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-300">
            <CloudOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Приложение работает в локальном режиме без Firebase. Для совместного доступа по коду настройте облачную синхронизацию.
            </span>
          </div>
        ) : null}

        <div>
          <label
            htmlFor={codeInputId}
            className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200"
          >
            Код поездки
          </label>
          <div className="relative">
            <Link2
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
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
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 font-mono text-base tracking-widest text-slate-900 uppercase placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-400"
            />
          </div>
        </div>

        {error ? (
          <p
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm font-medium text-red-700 dark:border-red-800/80 dark:bg-red-950/50 dark:text-red-300"
          >
            {error}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors duration-150 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Отмена
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-teal-600 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 dark:bg-teal-600 dark:hover:bg-teal-500"
          >
            {isSubmitting ? 'Подключаемся...' : 'Подключиться'}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
