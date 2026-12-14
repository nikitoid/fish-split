import { describe, expect, it } from 'vitest';
import { buildTripSummaryText } from '../../domain/shareText';
import type { TripBundle } from '../../types';

const createSampleBundle = (): TripBundle => ({
  trip: {
    id: 'trip-1',
    title: 'Выезд на Оку',
    date: '2026-06-15',
    currency: 'RUB',
    status: 'active',
    joinCode: 'AB12CD',
    createdAt: 1000,
    updatedAt: 1000,
  },
  participants: [
    { id: 'p1', tripId: 'trip-1', name: 'Пётр', createdAt: 1000, updatedAt: 1000 },
    { id: 'p2', tripId: 'trip-1', name: 'Иван', createdAt: 1000, updatedAt: 1000 },
  ],
  expenses: [
    {
      id: 'e1',
      tripId: 'trip-1',
      amountCents: 100000,
      payerId: 'p1',
      participantIds: ['p1', 'p2'],
      category: 'bait',
      comment: 'Прикормка',
      createdAt: 1000,
      updatedAt: 1000,
    },
    {
      id: 'e2',
      tripId: 'trip-1',
      amountCents: 2550,
      payerId: 'p1',
      participantIds: ['p1', 'p2'],
      category: 'drinks',
      comment: 'Вода',
      createdAt: 2000,
      updatedAt: 2000,
    },
  ],
  payments: [
    {
      id: 'p2__p1',
      tripId: 'trip-1',
      fromId: 'p2',
      toId: 'p1',
      amountCents: 51300,
      paid: true,
      updatedAt: 3000,
    },
  ],
});

describe('shareText domain', () => {
  it('formats complete summary with rounded amounts and paid marker', () => {
    const bundle = createSampleBundle();
    const text = buildTripSummaryText(bundle, { roundToWhole: true });

    expect(text).toContain('Выезд на Оку');
    expect(text).toContain('2026-06-15');
    expect(text).toContain('1 026 ₽');
    expect(text).toContain('Иван → Пётр: 513 ₽');
    expect(text).toContain('оплачено');
    expect(text).toContain('Прикормка и наживка');
    expect(text).toContain('Пиво и напитки');
  });

  it('formats summary with kopecks when roundToWhole is false', () => {
    const bundle = createSampleBundle();
    bundle.payments = [];
    const text = buildTripSummaryText(bundle, { roundToWhole: false });

    expect(text).toContain('1 025,50 ₽');
    expect(text).toContain('Иван → Пётр: 512,75 ₽');
    expect(text).not.toContain('оплачено');
  });

  it('shows settled message when no transfers are needed', () => {
    const bundle = createSampleBundle();
    bundle.expenses = [
      {
        id: 'e1',
        tripId: 'trip-1',
        amountCents: 50000,
        payerId: 'p1',
        participantIds: ['p1'],
        category: 'gear',
        comment: 'Снасти',
        createdAt: 1000,
        updatedAt: 1000,
      },
    ];
    bundle.payments = [];

    const text = buildTripSummaryText(bundle, { roundToWhole: true });
    expect(text).toContain('Все в расчёте');
  });
});
