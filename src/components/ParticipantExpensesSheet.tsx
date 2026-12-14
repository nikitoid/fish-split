import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';
import { formatCents } from '../domain/currency';
import { getLockedExpenseIdsForParticipant } from '../domain/participantExpenses';
import type { CurrencyCode, Expense, Participant } from '../types';
import { BottomSheet } from './BottomSheet';
import { CategoryIcon } from './ExpenseList';

export interface ParticipantExpensesSheetProps {
  isOpen: boolean;
  onClose: () => void;
  participant: Participant | null;
  participants: Participant[];
  expenses: Expense[];
  currency: CurrencyCode;
  onSave: (participantId: string, selectedExpenseIds: string[]) => Promise<number>;
}

/** Bottom sheet for bulk-toggling which expenses a single participant is included in. */
export function ParticipantExpensesSheet({
  isOpen,
  onClose,
  participant,
  participants,
  expenses,
  currency,
  onSave,
}: ParticipantExpensesSheetProps) {
  const activeParticipants = useMemo(
    () => participants.filter((p) => !p.deleted),
    [participants],
  );

  const activeExpenses = useMemo(
    () =>
      expenses
        .filter((e) => !e.deleted)
        .sort((a, b) => {
          if (b.createdAt !== a.createdAt) {
            return b.createdAt - a.createdAt;
          }
          return a.id.localeCompare(b.id);
        }),
    [expenses],
  );

  const participantNameById = useMemo(
    () => new Map(participants.map((p) => [p.id, p.name])),
    [participants],
  );

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen || !participant) {
      return;
    }
    setSelectedIds(
      activeExpenses
        .filter((expense) => expense.participantIds.includes(participant.id))
        .map((expense) => expense.id),
    );
    setError(null);
    setIsSubmitting(false);
  }, [isOpen, participant, activeExpenses]);

  const lockedIds = useMemo(
    () =>
      participant
        ? getLockedExpenseIdsForParticipant(activeExpenses, activeParticipants, participant.id)
        : new Set<string>(),
    [activeExpenses, activeParticipants, participant],
  );

  const toggleExpense = (expenseId: string) => {
    if (lockedIds.has(expenseId)) {
      return;
    }
    setSelectedIds((prev) =>
      prev.includes(expenseId)
        ? prev.filter((id) => id !== expenseId)
        : [...prev, expenseId],
    );
    if (error) {
      setError(null);
    }
  };

  const handleSelectAll = () => {
    setSelectedIds(activeExpenses.map((expense) => expense.id));
    if (error) {
      setError(null);
    }
  };

  const handleDeselectAll = () => {
    setSelectedIds(
      activeExpenses
        .filter((expense) => lockedIds.has(expense.id))
        .map((expense) => expense.id),
    );
    if (error) {
      setError(null);
    }
  };

  const handleSave = async () => {
    if (!participant) {
      return;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      const changedCount = await onSave(participant.id, selectedIds);
      if (changedCount > 0) {
        toast.success('Участие в тратах обновлено');
      }
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Не удалось обновить участие в тратах',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const allSelected =
    activeExpenses.length > 0 && selectedIds.length === activeExpenses.length;
  const noneDeselectable =
    selectedIds.length === 0 || selectedIds.every((id) => lockedIds.has(id));

  const sheetFooter = (
    <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
        Отмена
      </Button>
      <Button
        type="button"
        onClick={() => void handleSave()}
        disabled={isSubmitting || !participant}
      >
        {isSubmitting ? 'Сохраняем...' : 'Сохранить'}
      </Button>
    </div>
  );

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Участие в тратах"
      description={
        participant
          ? `Отметьте траты, в которых участвует ${participant.name}`
          : undefined
      }
      footer={sheetFooter}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            role="status"
            aria-atomic="true"
            className="text-xs font-medium text-muted-foreground tabular-nums"
          >
            Участвует: {selectedIds.length} из {activeExpenses.length}
          </span>

          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={allSelected || isSubmitting}
              onClick={handleSelectAll}
              className="px-2.5 text-primary hover:text-primary/80"
            >
              Выбрать все
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={noneDeselectable || isSubmitting}
              onClick={handleDeselectAll}
              className="px-2.5 text-muted-foreground hover:text-foreground"
            >
              Снять все
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          {activeExpenses.map((expense) => {
            const isChecked = selectedIds.includes(expense.id);
            const isLocked = lockedIds.has(expense.id);
            const payerName = participantNameById.get(expense.payerId) ?? 'Участник';
            const formattedAmount = formatCents(expense.amountCents, currency, {
              roundToWhole: expense.amountCents % 100 === 0,
            });

            return (
              <label
                key={expense.id}
                className={cn(
                  'flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition-colors',
                  isChecked
                    ? 'border-primary/50 bg-primary/10 text-foreground'
                    : 'border-border bg-surface-1 text-muted-foreground hover:bg-surface-2',
                  isLocked && 'cursor-not-allowed',
                )}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Checkbox
                    checked={isChecked}
                    disabled={isLocked || isSubmitting}
                    onCheckedChange={() => toggleExpense(expense.id)}
                    aria-label={expense.comment}
                  />
                  <div className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-primary">
                    <CategoryIcon category={expense.category} className="size-4" />
                  </div>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate text-sm font-semibold text-foreground">
                      {expense.comment}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      Оплатил: {payerName}
                      {isLocked ? ' · Единственный участник' : ''}
                    </span>
                  </div>
                </div>

                <span className="shrink-0 text-sm font-bold text-foreground tabular-nums">
                  {formattedAmount}
                </span>
              </label>
            );
          })}
        </div>

        {error ? (
          <p
            role="alert"
            className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm font-medium text-destructive"
          >
            {error}
          </p>
        ) : null}
      </div>
    </BottomSheet>
  );
}
