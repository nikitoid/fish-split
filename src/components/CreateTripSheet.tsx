import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, Plus, UserPlus, X } from 'lucide-react';
import { CURRENCY_LIST } from '../domain/currency';
import type { CreateTripInput } from '../store/AppContext';
import type { CurrencyCode, FriendSuggestion, Trip } from '../types';
import { BottomSheet } from './BottomSheet';

export interface CreateTripSheetProps {
  isOpen: boolean;
  onClose: () => void;
  friendSuggestions: FriendSuggestion[];
  onCreateTrip: (input: CreateTripInput) => Promise<Trip>;
}

function getTodayDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

/** Bottom sheet form for creating a new fishing trip with currency and quick friend selection. */
export function CreateTripSheet({
  isOpen,
  onClose,
  friendSuggestions,
  onCreateTrip,
}: CreateTripSheetProps) {
  const titleId = useId();
  const dateId = useId();
  const currencyId = useId();
  const participantId = useId();

  const [title, setTitle] = useState('');
  const [date, setDate] = useState(getTodayDateString);
  const [currency, setCurrency] = useState<CurrencyCode>('RUB');
  const [participantInput, setParticipantInput] = useState('');
  const [participants, setParticipants] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTitle('');
      setDate(getTodayDateString());
      setCurrency('RUB');
      setParticipantInput('');
      setParticipants([]);
      setError(null);
      setIsSubmitting(false);
    }
  }, [isOpen]);

  const normalizedAddedSet = useMemo(
    () => new Set(participants.map((name) => name.toLocaleLowerCase('ru-RU'))),
    [participants],
  );

  const availableSuggestions = useMemo(
    () =>
      friendSuggestions.filter(
        (item) => !normalizedAddedSet.has(item.name.toLocaleLowerCase('ru-RU')),
      ),
    [friendSuggestions, normalizedAddedSet],
  );

  const addParticipantName = (rawName: string) => {
    const cleaned = normalizeName(rawName);
    if (!cleaned) {
      return;
    }
    const key = cleaned.toLocaleLowerCase('ru-RU');
    if (!normalizedAddedSet.has(key)) {
      setParticipants((prev) => [...prev, cleaned]);
    }
    setError(null);
  };

  const handleAddManualParticipant = () => {
    if (!normalizeName(participantInput)) {
      return;
    }
    addParticipantName(participantInput);
    setParticipantInput('');
  };

  const handleRemoveParticipant = (nameToRemove: string) => {
    setParticipants((prev) => prev.filter((name) => name !== nameToRemove));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();

    const cleanedTitle = normalizeName(title);
    if (!cleanedTitle) {
      setError('Введите название поездки');
      return;
    }

    const pendingName = normalizeName(participantInput);
    const finalParticipants = [...participants];
    if (
      pendingName &&
      !finalParticipants.some(
        (item) => item.toLocaleLowerCase('ru-RU') === pendingName.toLocaleLowerCase('ru-RU'),
      )
    ) {
      finalParticipants.push(pendingName);
    }

    if (finalParticipants.length === 0) {
      setError('Добавьте хотя бы одного участника');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      await onCreateTrip({
        title: cleanedTitle,
        date,
        currency,
        participantNames: finalParticipants,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Не удалось создать поездку. Попробуйте снова.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Новая вылазка"
      description="Укажите название, валюту и компанию рыбаков"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor={titleId}
            className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200"
          >
            Название поездки
          </label>
          <input
            id={titleId}
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Например, Выезд на Волгу"
            className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-400"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor={dateId}
              className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Дата
            </label>
            <input
              id={dateId}
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-teal-400"
            />
          </div>

          <div>
            <label
              htmlFor={currencyId}
              className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Валюта
            </label>
            <select
              id={currencyId}
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="min-h-[44px] w-full cursor-pointer rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-teal-400"
            >
              {CURRENCY_LIST.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.code} ({item.symbol}) — {item.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor={participantId}
            className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200"
          >
            Имя участника
          </label>
          <div className="flex gap-2">
            <input
              id={participantId}
              type="text"
              value={participantInput}
              onChange={(e) => setParticipantInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddManualParticipant();
                }
              }}
              placeholder="Имя рыбака"
              className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-400"
            />
            <button
              type="button"
              onClick={handleAddManualParticipant}
              aria-label="Добавить участника"
              className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-teal-700 bg-teal-50 px-3.5 py-2 text-sm font-semibold text-teal-800 transition-colors duration-150 hover:bg-teal-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-teal-600 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-900/60"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>Добавить</span>
            </button>
          </div>

          {participants.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {participants.map((name) => (
                <span
                  key={name}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 pl-3 pr-1.5 text-sm font-medium text-teal-900 dark:border-teal-800 dark:bg-teal-950/70 dark:text-teal-200"
                >
                  <span>{name}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveParticipant(name)}
                    aria-label={`Удалить участника ${name}`}
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-teal-700 transition-colors hover:bg-teal-200/70 dark:text-teal-300 dark:hover:bg-teal-800"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          ) : null}

          {availableSuggestions.length > 0 ? (
            <div className="mt-3">
              <p className="mb-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                Быстрый выбор из прошлых поездок:
              </p>
              <div className="flex flex-wrap gap-2">
                {availableSuggestions.map((friend) => (
                  <button
                    key={friend.name}
                    type="button"
                    onClick={() => addParticipantName(friend.name)}
                    aria-label={`Добавить друга ${friend.name}`}
                    className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors duration-150 hover:border-amber-400 hover:bg-amber-50 hover:text-amber-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-amber-500 dark:hover:bg-amber-950/40 dark:hover:text-amber-300"
                  >
                    <Plus className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                    <span>{friend.name}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {participants.length === 1 ? (
            <p className="mt-2.5 flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Для деления трат обычно нужно минимум 2 участника.</span>
            </p>
          ) : null}
        </div>

        {error ? (
          <p
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm font-medium text-red-700 dark:border-red-800/80 dark:bg-red-950/50 dark:text-red-300"
          >
            {error}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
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
            {isSubmitting ? 'Создаём...' : 'Создать вылазку'}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
