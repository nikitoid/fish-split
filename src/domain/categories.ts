import type { ExpenseCategoryId } from '../types';

export interface CategoryMeta {
  id: ExpenseCategoryId;
  label: string;
  description: string;
  icon: string;
}

export const EXPENSE_CATEGORIES: readonly CategoryMeta[] = [
  {
    id: 'bait',
    label: 'Прикормка и наживка',
    description: 'Черви, опарыш, мотыль, бойлы, прикормочные смеси',
    icon: 'Fish',
  },
  {
    id: 'food',
    label: 'Еда и шашлык',
    description: 'Мясо, овощи, хлеб, уголь, уха, перекусы',
    icon: 'Utensils',
  },
  {
    id: 'drinks',
    label: 'Пиво и напитки',
    description: 'Вода, чай, кофе, пиво, лимонад',
    icon: 'Beer',
  },
  {
    id: 'fuel',
    label: 'Бензин и дорога',
    description: 'Топливо для авто и лодки, платные дороги, паром',
    icon: 'Fuel',
  },
  {
    id: 'gear',
    label: 'Снасти',
    description: 'Крючки, леска, грузила, кормушки, садок',
    icon: 'Anchor',
  },
  {
    id: 'other',
    label: 'Прочее',
    description: 'Батарейки, фонари, путёвка, стоянка',
    icon: 'Package',
  },
] as const;

const CATEGORY_MAP: Record<ExpenseCategoryId, CategoryMeta> = {
  bait: EXPENSE_CATEGORIES[0],
  food: EXPENSE_CATEGORIES[1],
  drinks: EXPENSE_CATEGORIES[2],
  fuel: EXPENSE_CATEGORIES[3],
  gear: EXPENSE_CATEGORIES[4],
  other: EXPENSE_CATEGORIES[5],
};

export function getCategoryMeta(id: ExpenseCategoryId): CategoryMeta {
  return CATEGORY_MAP[id] ?? CATEGORY_MAP.other;
}

export function resolveExpenseComment(comment: string, category: ExpenseCategoryId): string {
  const trimmed = comment.trim();
  if (trimmed.length > 0) {
    return trimmed;
  }
  return getCategoryMeta(category).label;
}
