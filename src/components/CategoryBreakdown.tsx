import { useMemo } from 'react';
import { PieChart } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { getCategoryMeta } from '../domain/categories';
import { formatCents } from '../domain/currency';
import { calculateCategoryTotals } from '../domain/settlement';
import type { CurrencyCode, Expense, ExpenseCategoryId } from '../types';
import { CategoryIcon } from './ExpenseList';

const CATEGORY_BAR_CLASS: Record<ExpenseCategoryId, string> = {
  bait: 'bg-teal-600 dark:bg-teal-400',
  food: 'bg-amber-500 dark:bg-amber-400',
  drinks: 'bg-sky-600 dark:bg-sky-400',
  fuel: 'bg-orange-500 dark:bg-orange-400',
  gear: 'bg-emerald-600 dark:bg-emerald-400',
  other: 'bg-slate-500 dark:bg-slate-400',
};

export interface CategoryBreakdownProps {
  expenses: Expense[];
  currency: CurrencyCode;
  roundSettlements?: boolean;
}

/** Visualizes trip spending by category with sorted horizontal progress bars and exact labels. */
export function CategoryBreakdown({
  expenses,
  currency,
  roundSettlements,
}: CategoryBreakdownProps) {
  const totals = useMemo(() => calculateCategoryTotals(expenses), [expenses]);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <PieChart className="h-4 w-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
          <span>По категориям</span>
        </CardTitle>
      </CardHeader>

      <CardContent>
        {totals.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Нет данных по категориям — добавьте первую трату.
          </p>
        ) : (
          <ul className="space-y-3.5">
            {totals.map((item) => {
              const meta = getCategoryMeta(item.category);
              const roundToWhole = roundSettlements ?? item.amountCents % 100 === 0;
              const formattedAmount = formatCents(item.amountCents, currency, {
                roundToWhole,
              });

              return (
                <li key={item.category} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-950/70 dark:text-teal-300">
                        <CategoryIcon category={item.category} className="h-4 w-4" />
                      </span>
                      <span className="truncate font-semibold text-foreground">{meta.label}</span>
                    </div>

                    <div className="flex shrink-0 items-center gap-2 tabular-nums">
                      <span className="font-bold text-foreground">{formattedAmount}</span>
                      <span className="w-11 text-right text-xs font-semibold text-muted-foreground">
                        {item.percentage}%
                      </span>
                    </div>
                  </div>

                  <Progress
                    value={item.percentage}
                    aria-label={`${meta.label}: ${item.percentage}%`}
                    indicatorClassName={CATEGORY_BAR_CLASS[item.category]}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
