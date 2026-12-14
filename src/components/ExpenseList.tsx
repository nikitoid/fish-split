import { useMemo } from 'react';
import { Anchor, Beer, Fish, Fuel, Package, Plus, Receipt, Utensils } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { getCategoryMeta } from '../domain/categories';
import { formatCents } from '../domain/currency';
import type { CurrencyCode, Expense, ExpenseCategoryId, Participant } from '../types';

export interface CategoryIconProps {
  category: ExpenseCategoryId;
  className?: string;
}

/** Renders the matching Lucide vector icon for an expense category. */
export function CategoryIcon({ category, className = 'h-4 w-4' }: CategoryIconProps) {
  switch (category) {
    case 'bait':
      return <Fish className={className} aria-hidden="true" />;
    case 'food':
      return <Utensils className={className} aria-hidden="true" />;
    case 'drinks':
      return <Beer className={className} aria-hidden="true" />;
    case 'fuel':
      return <Fuel className={className} aria-hidden="true" />;
    case 'gear':
      return <Anchor className={className} aria-hidden="true" />;
    case 'other':
    default:
      return <Package className={className} aria-hidden="true" />;
  }
}

export interface ExpenseListProps {
  expenses: Expense[];
  participants: Participant[];
  currency: CurrencyCode;
  onSelectExpense: (expense: Expense) => void;
  onAddExpenseClick?: () => void;
}

/** Sorted list of trip expenses with category icons, split badges, and tap-to-edit cards. */
export function ExpenseList({
  expenses,
  participants,
  currency,
  onSelectExpense,
  onAddExpenseClick,
}: ExpenseListProps) {
  const activeParticipants = useMemo(
    () => participants.filter((participant) => !participant.deleted),
    [participants],
  );

  const participantNameById = useMemo(
    () => new Map(participants.map((participant) => [participant.id, participant.name])),
    [participants],
  );

  const visibleExpenses = useMemo(
    () =>
      expenses
        .filter((expense) => !expense.deleted)
        .sort((a, b) => {
          if (b.createdAt !== a.createdAt) {
            return b.createdAt - a.createdAt;
          }
          return a.id.localeCompare(b.id);
        }),
    [expenses],
  );

  if (visibleExpenses.length === 0) {
    return (
      <Card className="border-dashed px-5 py-9 text-center">
        <div className="mx-auto mb-3 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-700 dark:bg-teal-950/70 dark:text-teal-300">
          <Receipt className="h-6 w-6" aria-hidden="true" />
        </div>
        <h3 className="text-base font-bold text-foreground">Трат пока нет</h3>
        <p className="mx-auto mt-1 max-w-xs text-sm text-muted-foreground">
          Добавьте первую покупку — прикормку, бензин или продукты для компании.
        </p>
        {onAddExpenseClick ? (
          <Button type="button" onClick={onAddExpenseClick} className="mt-4 px-5">
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Добавить первую трату</span>
          </Button>
        ) : null}
      </Card>
    );
  }

  return (
    <div className="space-y-2.5">
      {visibleExpenses.map((expense) => {
        const categoryMeta = getCategoryMeta(expense.category);
        const payerName = participantNameById.get(expense.payerId) ?? 'Участник';
        const isPartialSplit =
          activeParticipants.length > 0 && expense.participantIds.length < activeParticipants.length;
        const formattedAmount = formatCents(expense.amountCents, currency, {
          roundToWhole: expense.amountCents % 100 === 0,
        });

        return (
          <button
            key={expense.id}
            type="button"
            onClick={() => onSelectExpense(expense)}
            className="group flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3.5 text-left text-card-foreground transition-colors duration-150 hover:border-teal-500 hover:bg-teal-50/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:border-teal-500 dark:hover:bg-slate-800/80"
          >
            <div className="flex min-w-0 items-start gap-3">
              <div className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/70 dark:text-teal-300">
                <CategoryIcon category={expense.category} className="h-5 w-5" />
              </div>

              <div className="min-w-0 space-y-1">
                <p className="truncate text-sm font-bold text-foreground group-hover:text-teal-800 dark:group-hover:text-teal-300">
                  {expense.comment}
                </p>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                  <span className="truncate">Оплатил: {payerName}</span>
                  <span aria-hidden="true">•</span>
                  <span className="whitespace-nowrap">{categoryMeta.label}</span>
                  {isPartialSplit ? (
                    <Badge variant="amber" className="whitespace-nowrap px-2 py-0.5">
                      На {expense.participantIds.length} из {activeParticipants.length}
                    </Badge>
                  ) : null}
                </div>
              </div>
            </div>

            <span className="shrink-0 text-base font-bold tabular-nums text-foreground">
              {formattedAmount}
            </span>
          </button>
        );
      })}
    </div>
  );
}
