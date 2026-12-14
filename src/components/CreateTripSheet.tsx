import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, Plus, UserPlus, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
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
  const formId = useId();
  const titleId = useId();
  const dateId = useId();
  const currencyLabelId = useId();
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
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={onClose}>
            Отмена
          </Button>
          <Button type="submit" form={formId} disabled={isSubmitting}>
            {isSubmitting ? 'Создаём...' : 'Создать вылазку'}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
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

        <div className="flex flex-col gap-1.5">
          <Label htmlFor={dateId}>Дата</Label>
          <Input
            id={dateId}
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label id={currencyLabelId}>Валюта</Label>
          <ToggleGroup
            type="single"
            value={currency}
            onValueChange={(value) => {
              if (value) {
                setCurrency(value as CurrencyCode);
              }
            }}
            aria-labelledby={currencyLabelId}
            className="grid w-full grid-cols-5"
          >
            {CURRENCY_LIST.map((item) => (
              <ToggleGroupItem
                key={item.code}
                value={item.code}
                aria-label={`${item.code} (${item.symbol}) — ${item.name}`}
                className="flex min-w-0 items-center justify-center gap-1 px-1.5 text-xs font-bold"
              >
                <span>{item.symbol}</span>
                <span>{item.code}</span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        <div className="flex flex-col gap-2">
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
              className="shrink-0 border-primary/35 bg-primary/10 text-primary hover:bg-primary/15"
            >
              <UserPlus data-icon="inline-start" aria-hidden="true" />
              <span>Добавить</span>
            </Button>
          </div>

          {participants.length > 0 ? (
            <div className="flex flex-wrap gap-2 pt-1">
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
                    className="-my-1 -mr-1.5 inline-flex size-11 cursor-pointer items-center justify-center rounded-full text-primary transition-colors hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                </Badge>
              ))}
            </div>
          ) : null}

          {availableSuggestions.length > 0 ? (
            <div className="flex flex-col gap-1.5 pt-1">
              <p className="text-xs font-medium text-muted-foreground">
                Быстрый выбор из прошлых поездок:
              </p>
              <div className="flex flex-wrap gap-2">
                {availableSuggestions.map((friend) => (
                  <Button
                    key={friend.name}
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => addParticipantName(friend.name)}
                    aria-label={`Добавить друга ${friend.name}`}
                    className="rounded-full bg-surface-2/80 font-medium hover:border-secondary/45 hover:bg-accent hover:text-accent-foreground"
                  >
                    <Plus className="text-accent-foreground" data-icon="inline-start" aria-hidden="true" />
                    <span>{friend.name}</span>
                  </Button>
                ))}
              </div>
            </div>
          ) : null}

          {participants.length === 1 ? (
            <p className="flex items-center gap-2 rounded-xl border border-secondary/35 bg-accent px-3 py-2 text-xs text-accent-foreground">
              <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
              <span>Для деления трат обычно нужно минимум 2 участника.</span>
            </p>
          ) : null}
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
