import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { EXPENSE_CATEGORIES, resolveExpenseComment } from '../domain/categories';
import { CURRENCY_META, parseAmountToCents } from '../domain/currency';
import type { CurrencyCode, Expense, ExpenseCategoryId, Participant } from '../types';
import { BottomSheet } from './BottomSheet';
import { CategoryIcon } from './ExpenseList';

export interface ExpenseSheetSavePayload {
  amountCents: number;
  payerId: string;
  participantIds: string[];
  category: ExpenseCategoryId;
  comment: string;
}

export interface ExpenseSheetProps {
  isOpen: boolean;
  onClose: () => void;
  currency: CurrencyCode;
  participants: Participant[];
  expense?: Expense | null;
  onSave: (payload: ExpenseSheetSavePayload) => Promise<void> | void;
  onDelete?: (expenseId: string) => Promise<void> | void;
}

function formatCentsForInput(amountCents: number): string {
  const whole = Math.floor(amountCents / 100);
  const frac = amountCents % 100;
  if (frac === 0) {
    return String(whole);
  }
  return `${whole},${String(frac).padStart(2, '0')}`;
}

/** Bottom sheet form for fast expense creation, editing, category selection, and flexible splitting. */
export function ExpenseSheet({
  isOpen,
  onClose,
  currency,
  participants,
  expense,
  onSave,
  onDelete,
}: ExpenseSheetProps) {
  const amountInputId = useId();
  const commentInputId = useId();

  const activeParticipants = useMemo(
    () => participants.filter((participant) => !participant.deleted),
    [participants],
  );

  const [amountInput, setAmountInput] = useState('');
  const [payerId, setPayerId] = useState('');
  const [category, setCategory] = useState<ExpenseCategoryId>('bait');
  const [selectedParticipantIds, setSelectedParticipantIds] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isEditMode = Boolean(expense);
  const currencySymbol = CURRENCY_META[currency]?.symbol ?? '₽';

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const activeIds = activeParticipants.map((participant) => participant.id);
    if (expense) {
      const validSelected = expense.participantIds.filter((id) => activeIds.includes(id));
      setAmountInput(formatCentsForInput(expense.amountCents));
      setPayerId(activeIds.includes(expense.payerId) ? expense.payerId : (activeIds[0] ?? ''));
      setCategory(expense.category);
      setSelectedParticipantIds(validSelected.length > 0 ? validSelected : activeIds);
      setComment(expense.comment);
    } else {
      setAmountInput('');
      setPayerId(activeIds[0] ?? '');
      setCategory('bait');
      setSelectedParticipantIds(activeIds);
      setComment('');
    }
    setError(null);
    setIsSubmitting(false);
  }, [isOpen, expense, activeParticipants]);

  const toggleParticipant = (participantId: string) => {
    setSelectedParticipantIds((prev) => {
      if (prev.includes(participantId)) {
        if (prev.length <= 1) {
          return prev;
        }
        return prev.filter((id) => id !== participantId);
      }
      return [...prev, participantId];
    });
    if (error) {
      setError(null);
    }
  };

  const handleSelectAll = () => {
    setSelectedParticipantIds(activeParticipants.map((participant) => participant.id));
    if (error) {
      setError(null);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();

    const parsedCents = parseAmountToCents(amountInput);
    if (parsedCents === null || parsedCents <= 0) {
      setError('Введите корректную сумму больше нуля');
      return;
    }

    if (!payerId) {
      setError('Выберите, кто оплатил трату');
      return;
    }

    if (selectedParticipantIds.length === 0) {
      setError('Выберите хотя бы одного участника для деления');
      return;
    }

    const orderedParticipantIds = activeParticipants
      .map((participant) => participant.id)
      .filter((id) => selectedParticipantIds.includes(id));

    setError(null);
    setIsSubmitting(true);
    try {
      await onSave({
        amountCents: parsedCents,
        payerId,
        participantIds: orderedParticipantIds,
        category,
        comment: resolveExpenseComment(comment, category),
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Не удалось сохранить трату. Попробуйте снова.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!expense || !onDelete) {
      return;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      await onDelete(expense.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось удалить трату.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const allSelected =
    activeParticipants.length > 0 && selectedParticipantIds.length === activeParticipants.length;

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title={isEditMode ? 'Редактировать трату' : 'Новая трата'}
      description="Укажите сумму, плательщика, категорию и участников деления"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor={amountInputId}>Сумма ({currencySymbol})</Label>
          <Input
            id={amountInputId}
            type="text"
            inputMode="decimal"
            value={amountInput}
            onChange={(e) => {
              setAmountInput(e.target.value);
              if (error) setError(null);
            }}
            placeholder="0"
            className="min-h-[52px] text-2xl font-bold tabular-nums"
          />
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium text-foreground">Кто заплатил</p>
          <div className="flex flex-wrap gap-2">
            {activeParticipants.map((participant) => {
              const isSelected = payerId === participant.id;
              return (
                <Button
                  key={participant.id}
                  type="button"
                  variant={isSelected ? 'default' : 'outline'}
                  aria-pressed={isSelected}
                  onClick={() => {
                    setPayerId(participant.id);
                    if (error) setError(null);
                  }}
                  className="max-w-full whitespace-nowrap rounded-full px-3.5"
                >
                  <span className="truncate">{participant.name}</span>
                </Button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium text-foreground">Категория</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {EXPENSE_CATEGORIES.map((item) => {
              const isSelected = category === item.id;
              return (
                <Button
                  key={item.id}
                  type="button"
                  variant={isSelected ? 'default' : 'outline'}
                  aria-pressed={isSelected}
                  onClick={() => setCategory(item.id)}
                  className="h-auto min-h-[44px] justify-start gap-2 px-3 py-2 text-left text-xs font-semibold sm:text-sm"
                >
                  <CategoryIcon category={item.id} className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </Button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <p className="text-sm font-medium text-foreground">На кого делим</p>
              <span
                role="status"
                aria-atomic="true"
                className="text-xs font-medium text-muted-foreground tabular-nums"
              >
                Выбрано: {selectedParticipantIds.length} из {activeParticipants.length}
              </span>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={allSelected}
              onClick={handleSelectAll}
              className="px-2.5 text-teal-700 hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300"
            >
              Выбрать всех
            </Button>
          </div>

          <div className="flex flex-wrap gap-2">
            {activeParticipants.map((participant) => {
              const isChecked = selectedParticipantIds.includes(participant.id);
              const isLastSelected = isChecked && selectedParticipantIds.length === 1;

              return (
                <label
                  key={participant.id}
                  className={cn(
                    'inline-flex min-h-[44px] max-w-full cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition-colors',
                    isChecked
                      ? 'border-teal-500 bg-teal-50/70 text-teal-900 dark:border-teal-600 dark:bg-teal-950/50 dark:text-teal-100'
                      : 'border-border bg-card text-muted-foreground hover:bg-muted/60',
                    isLastSelected && 'cursor-not-allowed',
                  )}
                >
                  <Checkbox
                    checked={isChecked}
                    disabled={isLastSelected}
                    onCheckedChange={() => toggleParticipant(participant.id)}
                    aria-label={participant.name}
                  />
                  <span className="truncate">{participant.name}</span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={commentInputId}>Комментарий (необязательно)</Label>
          <Input
            id={commentInputId}
            type="text"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Если пусто — подставится название категории"
          />
        </div>

        {error ? (
          <p
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm font-medium text-red-700 dark:border-red-800/80 dark:bg-red-950/50 dark:text-red-300"
          >
            {error}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:items-center sm:justify-between">
          {isEditMode && onDelete ? (
            <Button
              type="button"
              variant="destructive"
              disabled={isSubmitting}
              onClick={() => void handleDelete()}
              className="sm:mr-auto"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Удалить трату</span>
            </Button>
          ) : null}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Отмена
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting
                ? 'Сохраняем...'
                : isEditMode
                  ? 'Сохранить изменения'
                  : 'Добавить трату'}
            </Button>
          </div>
        </div>
      </form>
    </BottomSheet>
  );
}
