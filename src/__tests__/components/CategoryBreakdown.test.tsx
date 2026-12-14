import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CategoryBreakdown } from '../../components/CategoryBreakdown';
import type { Expense } from '../../types';

const EXPENSES: Expense[] = [
  {
    id: 'e1',
    tripId: 't1',
    amountCents: 150000,
    payerId: 'p1',
    participantIds: ['p1', 'p2'],
    category: 'bait',
    comment: 'Прикормка',
    createdAt: 1000,
    updatedAt: 1000,
  },
  {
    id: 'e2',
    tripId: 't1',
    amountCents: 50000,
    payerId: 'p2',
    participantIds: ['p1', 'p2'],
    category: 'drinks',
    comment: 'Напитки',
    createdAt: 2000,
    updatedAt: 2000,
  },
  {
    id: 'e-deleted',
    tripId: 't1',
    amountCents: 900000,
    payerId: 'p1',
    participantIds: ['p1', 'p2'],
    category: 'gear',
    comment: 'Удалённые снасти',
    createdAt: 3000,
    updatedAt: 3000,
    deleted: true,
  },
];

describe('CategoryBreakdown', () => {
  it('отображает суммы, процентную долю и прогресс-бары по непустым категориям в порядке убывания', () => {
    render(
      <CategoryBreakdown
        expenses={EXPENSES}
        currency="RUB"
        roundSettlements={true}
      />,
    );

    expect(screen.getByText('Прикормка и наживка')).toBeInTheDocument();
    expect(screen.getByText('1 500 ₽')).toBeInTheDocument();
    expect(screen.getByText('75%')).toBeInTheDocument();

    expect(screen.getByText('Пиво и напитки')).toBeInTheDocument();
    expect(screen.getByText('500 ₽')).toBeInTheDocument();
    expect(screen.getByText('25%')).toBeInTheDocument();

    expect(screen.queryByText('Снасти')).not.toBeInTheDocument();
    expect(screen.queryByText('Еда и шашлык')).not.toBeInTheDocument();

    const progressBars = screen.getAllByRole('progressbar');
    expect(progressBars).toHaveLength(2);
    expect(progressBars[0]).toHaveAttribute('aria-valuenow', '75');
    expect(progressBars[1]).toHaveAttribute('aria-valuenow', '25');
  });

  it('показывает пустое состояние, когда активных трат нет', () => {
    render(<CategoryBreakdown expenses={[]} currency="RUB" roundSettlements={true} />);

    expect(screen.getByText(/Нет данных по категориям/i)).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });
});
