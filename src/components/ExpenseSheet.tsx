import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn, getInitials } from '@/lib/utils';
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
  const formId = useId();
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
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

  const isEditMode = Boolean(expense);
  const currencySymbol = CURRENCY_META[currency]?.symbol ?? '₽';

  useEffect(() => {
    if (!isOpen) {
      setIsDeleteDialogOpen(false);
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
    setIsDeleteDialogOpen(false);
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
      setIsDeleteDialogOpen(false);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось удалить трату.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const allSelected =
    activeParticipants.length > 0 && selectedParticipantIds.length === activeParticipants.length;

  const sheetFooter = (
    <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
      {isEditMode && onDelete ? (
        <Button
          type="button"
          variant="destructive"
          disabled={isSubmitting}
          onClick={() => setIsDeleteDialogOpen(true)}
          className="sm:mr-auto"
        >
          <Trash2 data-icon="inline-start" aria-hidden="true" />
          <span>Удалить трату</span>
        </Button>
      ) : null}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
          Отмена
        </Button>
        <Button type="submit" form={formId} disabled={isSubmitting}>
          {isSubmitting
            ? 'Сохраняем...'
            : isEditMode
              ? 'Сохранить изменения'
              : 'Добавить трату'}
        </Button>
      </div>
    </div>
  );

  return (
    <>
      <BottomSheet
        isOpen={isOpen}
        onClose={onClose}
        title={isEditMode ? 'Редактировать трату' : 'Новая трата'}
        description="Укажите сумму, плательщика, категорию и участников деления"
        footer={sheetFooter}
      >
        <form id={formId} onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5 rounded-2xl border border-border/80 bg-surface-2/70 p-4 transition-[border-color,background-color] focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/25">
            <Label
              htmlFor={amountInputId}
              className="text-xs font-semibold tracking-wide text-muted-foreground uppercase"
            >
              Сумма ({currencySymbol})
            </Label>
            <div className="flex items-baseline gap-2">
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
                className="h-auto min-h-[44px] flex-1 border-0 bg-transparent p-0 text-3xl font-extrabold tracking-tight shadow-none focus-visible:ring-0 tabular-nums"
              />
              <span className="shrink-0 text-2xl font-bold text-primary" aria-hidden="true">
                {currencySymbol}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2">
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
                    className="max-w-full rounded-full pr-3.5 pl-1.5 whitespace-nowrap"
                  >
                    <Avatar className="size-7 shrink-0" aria-hidden="true">
                      <AvatarFallback
                        className={cn(
                          'text-[11px] font-bold',
                          isSelected
                            ? 'bg-primary-foreground/20 text-primary-foreground'
                            : 'bg-primary/12 text-primary',
                        )}
                      >
                        {getInitials(participant.name)}
                      </AvatarFallback>
                    </Avatar>
                    <span className="truncate">{participant.name}</span>
                  </Button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-2">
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
                    <CategoryIcon category={item.id} className="size-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </Button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-2">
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
                className="px-2.5 text-primary hover:text-primary/80"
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
                        ? 'border-primary/50 bg-primary/10 text-foreground'
                        : 'border-border bg-surface-1 text-muted-foreground hover:bg-surface-2',
                      isLastSelected && 'cursor-not-allowed',
                    )}
                  >
                    <Checkbox
                      checked={isChecked}
                      disabled={isLastSelected}
                      onCheckedChange={() => toggleParticipant(participant.id)}
                      aria-label={participant.name}
                    />
                    <Avatar className="size-6 shrink-0" aria-hidden="true">
                      <AvatarFallback
                        className={cn(
                          'text-[10px] font-bold',
                          isChecked
                            ? 'bg-primary/15 text-primary'
                            : 'bg-surface-2 text-muted-foreground',
                        )}
                      >
                        {getInitials(participant.name)}
                      </AvatarFallback>
                    </Avatar>
                    <span className="truncate">{participant.name}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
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
              className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm font-medium text-destructive"
            >
              {error}
            </p>
          ) : null}
        </form>
      </BottomSheet>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Удалить трату?</AlertDialogTitle>
            <AlertDialogDescription>
              {expense?.comment
                ? `Трата «${expense.comment}» будет удалена без возможности восстановления.`
                : 'Эта трата будет удалена без возможности восстановления.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isSubmitting}>Отмена</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isSubmitting}
              onClick={() => void handleDelete()}
            >
              Удалить
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
