import { memo, useMemo } from 'react';
import { Beer, Fish, Flame, Fuel, Package, Plus, Receipt, Utensils } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn, getInitials } from '@/lib/utils';
import { getCategoryMeta } from '../domain/categories';
import { formatCents } from '../domain/currency';
import type { CurrencyCode, Expense, ExpenseCategoryId, Participant } from '../types';
import { AnimatedList, AnimatedListItem } from './motion/MotionPrimitives';

const MAX_ANIMATED_ITEMS = 8;

const CATEGORY_TONE_CLASSES: Record<ExpenseCategoryId, string> = {
  bait: 'bg-primary/14 text-primary',
  food: 'bg-accent text-accent-foreground',
  drinks: 'bg-secondary/22 text-accent-foreground',
  fuel: 'bg-destructive/12 text-destructive',
  gear: 'bg-primary/10 text-primary ring-1 ring-inset ring-primary/20',
  other: 'bg-surface-2 text-muted-foreground',
};

export interface CategoryIconProps {
  category: ExpenseCategoryId;
  className?: string;
}

/** Renders the matching Lucide vector icon for an expense category. */
export function CategoryIcon({ category, className = 'size-4' }: CategoryIconProps) {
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
      return <Flame className={className} aria-hidden="true" />;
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
export const ExpenseList = memo(function ExpenseList({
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
      <Card className="flex flex-col items-center border-dashed bg-surface-1 px-5 py-9 text-center shadow-elevation-1">
        <div className="mb-3 inline-flex size-12 items-center justify-center rounded-2xl bg-primary/12 text-primary">
          <Receipt className="size-6" aria-hidden="true" />
        </div>
        <h3 className="text-base font-bold text-foreground">Трат пока нет</h3>
        <p className="mx-auto mt-1 max-w-xs text-sm text-muted-foreground">
          Добавьте первую покупку — прикормку, бензин или продукты для компании.
        </p>
        {onAddExpenseClick ? (
          <Button type="button" onClick={onAddExpenseClick} className="mt-4 px-5">
            <Plus data-icon="inline-start" aria-hidden="true" />
            <span>Добавить первую трату</span>
          </Button>
        ) : null}
      </Card>
    );
  }

  return (
    <AnimatedList className="gap-2.5">
      {visibleExpenses.map((expense, index) => {
        const categoryMeta = getCategoryMeta(expense.category);
        const payerName = participantNameById.get(expense.payerId) ?? 'Участник';
        const isPartialSplit =
          activeParticipants.length > 0 && expense.participantIds.length < activeParticipants.length;
        const formattedAmount = formatCents(expense.amountCents, currency, {
          roundToWhole: expense.amountCents % 100 === 0,
        });

        const button = (
          <button
            type="button"
            onClick={() => onSelectExpense(expense)}
            className="group flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-border bg-surface-1 p-3.5 text-left text-card-foreground shadow-elevation-1 transition-[transform,background-color,border-color] duration-150 hover:border-primary/40 hover:bg-surface-2/60 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="flex min-w-0 items-start gap-3">
              <div
                className={cn(
                  'mt-0.5 inline-flex size-10 shrink-0 items-center justify-center rounded-xl',
                  CATEGORY_TONE_CLASSES[expense.category] ?? CATEGORY_TONE_CLASSES.other,
                )}
              >
                <CategoryIcon category={expense.category} className="size-5" />
              </div>

              <div className="flex min-w-0 flex-col gap-1.5">
                <p className="truncate text-sm font-bold text-foreground transition-colors group-hover:text-primary">
                  {expense.comment}
                </p>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                  <span className="inline-flex min-w-0 items-center gap-1.5">
                    <Avatar className="size-5 shrink-0" aria-hidden="true">
                      <AvatarFallback className="bg-primary/12 text-[10px] font-bold text-primary">
                        {getInitials(payerName)}
                      </AvatarFallback>
                    </Avatar>
                    <span className="truncate">Оплатил: {payerName}</span>
                  </span>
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

            <span className="shrink-0 text-base font-extrabold tracking-tight text-foreground tabular-nums">
              {formattedAmount}
            </span>
          </button>
        );

        if (index < MAX_ANIMATED_ITEMS) {
          return (
            <AnimatedListItem key={expense.id} className="list-card-optimize">
              {button}
            </AnimatedListItem>
          );
        }

        return (
          <div key={expense.id} className="list-card-optimize">
            {button}
          </div>
        );
      })}
    </AnimatedList>
  );
});
