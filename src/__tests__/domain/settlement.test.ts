import { describe, expect, it } from 'vitest';
import {
  EXPENSE_CATEGORIES,
  getCategoryMeta,
  resolveExpenseComment,
} from '../../domain/categories';
import {
  calculateCategoryTotals,
  calculateOptimalTransfers,
  calculateParticipantSummaries,
  makePaymentId,
  mergeTransfersWithPayments,
  splitAmountEvenly,
} from '../../domain/settlement';
import type { Expense, Participant, PaymentRecord } from '../../types';

const makeParticipant = (id: string, name: string, deleted = false): Participant => ({
  id,
  tripId: 'trip-1',
  name,
  createdAt: 1000,
  updatedAt: 1000,
  ...(deleted ? { deleted: true } : {}),
});

const makeExpense = (
  overrides: Partial<Expense> & Pick<Expense, 'id' | 'amountCents' | 'payerId' | 'participantIds'>,
): Expense => ({
  tripId: 'trip-1',
  category: 'other',
  comment: '',
  createdAt: 1000,
  updatedAt: 1000,
  ...overrides,
});

describe('categories domain', () => {
  it('defines all 6 fishing trip categories and resolves comments', () => {
    expect(EXPENSE_CATEGORIES).toHaveLength(6);
    expect(getCategoryMeta('bait').label).toBe('Прикормка и наживка');
    expect(getCategoryMeta('food').label).toBe('Еда и шашлык');
    expect(getCategoryMeta('drinks').label).toBe('Пиво и напитки');
    expect(getCategoryMeta('fuel').label).toBe('Бензин и дорога');
    expect(getCategoryMeta('gear').label).toBe('Снасти');
    expect(getCategoryMeta('other').label).toBe('Прочее');

    expect(resolveExpenseComment('  Опарыш и черви  ', 'bait')).toBe('Опарыш и черви');
    expect(resolveExpenseComment('   ', 'bait')).toBe('Прикормка и наживка');
    expect(resolveExpenseComment('', 'drinks')).toBe('Пиво и напитки');
  });
});

describe('settlement domain', () => {
  describe('splitAmountEvenly', () => {
    it('splits evenly divisible amounts accurately', () => {
      expect(splitAmountEvenly(30000, ['p1', 'p2', 'p3'])).toEqual({
        p1: 10000,
        p2: 10000,
        p3: 10000,
      });
    });

    it('distributes non-divisible remainder deterministically without losing a cent', () => {
      const splitA = splitAmountEvenly(10000, ['p3', 'p1', 'p2']);
      const splitB = splitAmountEvenly(10000, ['p1', 'p2', 'p3']);

      expect(splitA).toEqual(splitB);
      const values = Object.values(splitA);
      expect(values.reduce((acc, v) => acc + v, 0)).toBe(10000);
      expect(splitA).toEqual({
        p1: 3334,
        p2: 3333,
        p3: 3333,
      });
    });

    it('returns empty record for empty participant list', () => {
      expect(splitAmountEvenly(10000, [])).toEqual({});
    });
  });

  describe('calculateParticipantSummaries', () => {
    it('calculates paid, share and balance for single payer on all participants', () => {
      const participants = [
        makeParticipant('p1', 'Иван'),
        makeParticipant('p2', 'Пётр'),
        makeParticipant('p3', 'Сергей'),
      ];
      const expenses = [
        makeExpense({
          id: 'e1',
          amountCents: 30000,
          payerId: 'p1',
          participantIds: ['p1', 'p2', 'p3'],
          category: 'bait',
        }),
      ];

      const summaries = calculateParticipantSummaries(participants, expenses);
      expect(summaries).toEqual([
        { participantId: 'p1', name: 'Иван', paidCents: 30000, shareCents: 10000, balanceCents: 20000 },
        { participantId: 'p2', name: 'Пётр', paidCents: 0, shareCents: 10000, balanceCents: -10000 },
        { participantId: 'p3', name: 'Сергей', paidCents: 0, shareCents: 10000, balanceCents: -10000 },
      ]);
    });

    it('keeps sum of balances equal to zero when amount is not divisible', () => {
      const participants = [
        makeParticipant('p1', 'Иван'),
        makeParticipant('p2', 'Пётр'),
        makeParticipant('p3', 'Сергей'),
      ];
      const expenses = [
        makeExpense({
          id: 'e1',
          amountCents: 10000,
          payerId: 'p1',
          participantIds: ['p1', 'p2', 'p3'],
        }),
      ];

      const summaries = calculateParticipantSummaries(participants, expenses);
      const totalShares = summaries.reduce((acc, s) => acc + s.shareCents, 0);
      const totalBalance = summaries.reduce((acc, s) => acc + s.balanceCents, 0);

      expect(totalShares).toBe(10000);
      expect(totalBalance).toBe(0);
    });

    it('excludes non-participating members from partial expense', () => {
      const participants = [
        makeParticipant('p1', 'Иван'),
        makeParticipant('p2', 'Пётр'),
        makeParticipant('p3', 'Сергей'),
        makeParticipant('p4', 'Алексей'),
      ];
      const expenses = [
        makeExpense({
          id: 'e1',
          amountCents: 20000,
          payerId: 'p1',
          participantIds: ['p1', 'p2'],
          category: 'drinks',
        }),
      ];

      const summaries = calculateParticipantSummaries(participants, expenses);
      const byId = Object.fromEntries(summaries.map((s) => [s.participantId, s]));

      expect(byId.p1.balanceCents).toBe(10000);
      expect(byId.p2.balanceCents).toBe(-10000);
      expect(byId.p3.shareCents).toBe(0);
      expect(byId.p3.balanceCents).toBe(0);
      expect(byId.p4.shareCents).toBe(0);
      expect(byId.p4.balanceCents).toBe(0);
    });

    it('ignores deleted expenses and deleted participants', () => {
      const participants = [
        makeParticipant('p1', 'Иван'),
        makeParticipant('p2', 'Пётр'),
        makeParticipant('p3', 'Удалённый', true),
      ];
      const expenses = [
        makeExpense({
          id: 'e1',
          amountCents: 10000,
          payerId: 'p1',
          participantIds: ['p1', 'p2', 'p3'],
        }),
        makeExpense({
          id: 'e2',
          amountCents: 50000,
          payerId: 'p2',
          participantIds: ['p1', 'p2'],
          deleted: true,
        }),
      ];

      const summaries = calculateParticipantSummaries(participants, expenses);
      expect(summaries).toHaveLength(2);
      expect(summaries.find((s) => s.participantId === 'p1')?.balanceCents).toBe(5000);
      expect(summaries.find((s) => s.participantId === 'p2')?.balanceCents).toBe(-5000);
    });
  });

  describe('calculateOptimalTransfers', () => {
    it('settles all balances to zero with minimal transfer count', () => {
      const participants = [
        makeParticipant('p1', 'Иван'),
        makeParticipant('p2', 'Пётр'),
        makeParticipant('p3', 'Сергей'),
        makeParticipant('p4', 'Алексей'),
      ];
      const expenses = [
        makeExpense({
          id: 'e1',
          amountCents: 40000,
          payerId: 'p1',
          participantIds: ['p1', 'p2', 'p3', 'p4'],
          category: 'food',
        }),
        makeExpense({
          id: 'e2',
          amountCents: 12000,
          payerId: 'p2',
          participantIds: ['p1', 'p2', 'p3', 'p4'],
          category: 'bait',
        }),
        makeExpense({
          id: 'e3',
          amountCents: 8055,
          payerId: 'p3',
          participantIds: ['p2', 'p3'],
          category: 'drinks',
        }),
      ];

      const summaries = calculateParticipantSummaries(participants, expenses);
      const transfers = calculateOptimalTransfers(summaries, { roundToWhole: false });

      expect(transfers.length).toBeLessThanOrEqual(participants.length - 1);
      expect(transfers.length).toBeGreaterThan(0);

      const remaining = new Map(summaries.map((s) => [s.participantId, s.balanceCents]));
      for (const transfer of transfers) {
        expect(transfer.amountCents).toBeGreaterThan(0);
        remaining.set(transfer.fromId, (remaining.get(transfer.fromId) ?? 0) + transfer.amountCents);
        remaining.set(transfer.toId, (remaining.get(transfer.toId) ?? 0) - transfer.amountCents);
      }

      for (const value of remaining.values()) {
        expect(value).toBe(0);
      }
    });

    it('rounds transfers to whole units (100 cents) when roundToWhole is true', () => {
      const participants = [
        makeParticipant('p1', 'Иван'),
        makeParticipant('p2', 'Пётр'),
        makeParticipant('p3', 'Сергей'),
      ];
      const expenses = [
        makeExpense({
          id: 'e1',
          amountCents: 10000,
          payerId: 'p1',
          participantIds: ['p1', 'p2', 'p3'],
        }),
      ];

      const summaries = calculateParticipantSummaries(participants, expenses);

      const exactTransfers = calculateOptimalTransfers(summaries, { roundToWhole: false });
      expect(exactTransfers.every((t) => t.amountCents === 3333)).toBe(true);

      const roundedTransfers = calculateOptimalTransfers(summaries, { roundToWhole: true });
      expect(roundedTransfers).toHaveLength(2);
      for (const transfer of roundedTransfers) {
        expect(transfer.amountCents % 100).toBe(0);
        expect(transfer.amountCents).toBe(3300);
      }
    });
  });

  describe('calculateCategoryTotals', () => {
    it('aggregates active expenses by category and sorts descending', () => {
      const expenses = [
        makeExpense({ id: 'e1', amountCents: 30000, payerId: 'p1', participantIds: ['p1'], category: 'food' }),
        makeExpense({ id: 'e2', amountCents: 10000, payerId: 'p1', participantIds: ['p1'], category: 'bait' }),
        makeExpense({ id: 'e3', amountCents: 20000, payerId: 'p1', participantIds: ['p1'], category: 'food' }),
        makeExpense({
          id: 'e4',
          amountCents: 99999,
          payerId: 'p1',
          participantIds: ['p1'],
          category: 'gear',
          deleted: true,
        }),
      ];

      const totals = calculateCategoryTotals(expenses);
      expect(totals).toEqual([
        { category: 'food', amountCents: 50000, count: 2, percentage: 83.3 },
        { category: 'bait', amountCents: 10000, count: 1, percentage: 16.7 },
      ]);
    });
  });

  describe('mergeTransfersWithPayments', () => {
    it('preserves paid status when pair and amount match, and resets when amount changes', () => {
      const transfers = [
        { fromId: 'p2', toId: 'p1', amountCents: 50000 },
        { fromId: 'p3', toId: 'p1', amountCents: 35000 },
      ];
      const payments: PaymentRecord[] = [
        {
          id: makePaymentId('p2', 'p1'),
          tripId: 'trip-1',
          fromId: 'p2',
          toId: 'p1',
          amountCents: 50000,
          paid: true,
          updatedAt: 2000,
        },
        {
          id: makePaymentId('p3', 'p1'),
          tripId: 'trip-1',
          fromId: 'p3',
          toId: 'p1',
          amountCents: 30000, // stale amount
          paid: true,
          updatedAt: 2000,
        },
      ];

      const merged = mergeTransfersWithPayments(transfers, payments, 'trip-1');
      expect(merged).toEqual([
        {
          paymentId: 'p2__p1',
          tripId: 'trip-1',
          fromId: 'p2',
          toId: 'p1',
          amountCents: 50000,
          paid: true,
        },
        {
          paymentId: 'p3__p1',
          tripId: 'trip-1',
          fromId: 'p3',
          toId: 'p1',
          amountCents: 35000,
          paid: false,
        },
      ]);
    });
  });
});
