import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, Plus, UserPlus, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
        <div className="space-y-1.5">
          <Label htmlFor={titleId}>Название поездки</Label>
          <Input
            id={titleId}
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Например, Выезд на Волгу"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor={dateId}>Дата</Label>
            <Input
              id={dateId}
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={currencyId}>Валюта</Label>
            <select
              id={currencyId}
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="min-h-[44px] w-full cursor-pointer rounded-xl border border-input bg-card px-3.5 py-2.5 text-base text-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25 dark:bg-slate-800"
            >
              {CURRENCY_LIST.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.code} ({item.symbol}) — {item.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={participantId}>Имя участника</Label>
          <div className="flex gap-2">
            <Input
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
              className="min-w-0 flex-1"
            />
            <Button
              type="button"
              variant="outline"
              onClick={handleAddManualParticipant}
              aria-label="Добавить участника"
              className="shrink-0 border-teal-700 bg-teal-50 text-teal-800 hover:bg-teal-100 dark:border-teal-600 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-900/60"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>Добавить</span>
            </Button>
          </div>

          {participants.length > 0 ? (
            <div className="flex flex-wrap gap-2 pt-2">
              {participants.map((name) => (
                <Badge
                  key={name}
                  variant="teal"
                  className="min-h-[36px] gap-1.5 pl-3 pr-1.5 text-sm font-medium"
                >
                  <span>{name}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveParticipant(name)}
                    aria-label={`Удалить участника ${name}`}
                    className="-my-1 -mr-1.5 inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-teal-700 transition-colors hover:bg-teal-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-teal-300 dark:hover:bg-teal-800"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </Badge>
              ))}
            </div>
          ) : null}

          {availableSuggestions.length > 0 ? (
            <div className="pt-2">
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">
                Быстрый выбор из прошлых поездок:
              </p>
              <div className="flex flex-wrap gap-2">
                {availableSuggestions.map((friend) => (
                  <Button
                    key={friend.name}
                    type="button"
                    variant="outline"
                    onClick={() => addParticipantName(friend.name)}
                    aria-label={`Добавить друга ${friend.name}`}
                    className="rounded-full bg-muted/60 px-3 py-1.5 font-medium hover:border-amber-400 hover:bg-amber-50 hover:text-amber-900 dark:hover:border-amber-500 dark:hover:bg-amber-950/40 dark:hover:text-amber-300"
                  >
                    <Plus className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                    <span>{friend.name}</span>
                  </Button>
                ))}
              </div>
            </div>
          ) : null}

          {participants.length === 1 ? (
            <p className="mt-2 flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-300">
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
          <Button type="button" variant="outline" onClick={onClose}>
            Отмена
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Создаём...' : 'Создать вылазку'}
          </Button>
        </div>
      </form>
    </BottomSheet>
  );
}
