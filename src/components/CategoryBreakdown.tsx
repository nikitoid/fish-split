import { memo, useMemo } from 'react';
import { PieChart } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import { getCategoryMeta } from '../domain/categories';
import { formatCents } from '../domain/currency';
import { calculateCategoryTotals } from '../domain/settlement';
import type { CurrencyCode, Expense, ExpenseCategoryId } from '../types';
import { CategoryIcon } from './ExpenseList';
import { AnimatedList, AnimatedListItem } from './motion/MotionPrimitives';

const CATEGORY_BAR_CLASS: Record<ExpenseCategoryId, string> = {
  bait: 'bg-category-bait',
  food: 'bg-category-food',
  drinks: 'bg-category-drinks',
  fuel: 'bg-category-fuel',
  gear: 'bg-category-gear',
  other: 'bg-category-other',
};

const CATEGORY_ICON_CLASS: Record<ExpenseCategoryId, string> = {
  bait: 'bg-category-bait/14 text-category-bait',
  food: 'bg-category-food/14 text-category-food',
  drinks: 'bg-category-drinks/14 text-category-drinks',
  fuel: 'bg-category-fuel/14 text-category-fuel',
  gear: 'bg-category-gear/14 text-category-gear',
  other: 'bg-category-other/16 text-category-other',
};

export interface CategoryBreakdownProps {
  expenses: Expense[];
  currency: CurrencyCode;
  roundSettlements?: boolean;
}

/** Visualizes trip spending by category with sorted horizontal progress bars and exact labels. */
export const CategoryBreakdown = memo(function CategoryBreakdown({
  expenses,
  currency,
  roundSettlements,
}: CategoryBreakdownProps) {
  const totals = useMemo(() => calculateCategoryTotals(expenses), [expenses]);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <PieChart className="size-4 text-primary" aria-hidden="true" />
          <span>По категориям</span>
        </CardTitle>
      </CardHeader>

      <CardContent>
        {totals.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Нет данных по категориям — добавьте первую трату.
          </p>
        ) : (
          <AnimatedList className="gap-3.5">
            {totals.map((item) => {
              const meta = getCategoryMeta(item.category);
              const roundToWhole = roundSettlements ?? item.amountCents % 100 === 0;
              const formattedAmount = formatCents(item.amountCents, currency, {
                roundToWhole,
              });

              return (
                <AnimatedListItem key={item.category} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={cn(
                          'inline-flex size-7 shrink-0 items-center justify-center rounded-lg',
                          CATEGORY_ICON_CLASS[item.category],
                        )}
                      >
                        <CategoryIcon category={item.category} className="size-4" />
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
                </AnimatedListItem>
              );
            })}
          </AnimatedList>
        )}
      </CardContent>
    </Card>
  );
});
