import { beforeEach, describe, expect, it } from 'vitest';
import { resetDB } from '../../storage/db';
import {
  DEFAULT_APP_SETTINGS,
  getAllTripSummaries,
  getAppSettings,
  getExpense,
  getExpensesByTrip,
  getParticipant,
  getParticipantsByTrip,
  getPayment,
  getPaymentsByTrip,
  getTrip,
  getTripBundle,
  getTrips,
  saveAppSettings,
  saveExpense,
  saveParticipant,
  savePayment,
  saveTrip,
  saveTripBundle,
  softDeleteExpense,
  softDeleteParticipant,
  softDeleteTrip,
} from '../../storage/localStore';
import type { Expense, Participant, PaymentRecord, Trip, TripBundle } from '../../types';

function makeTrip(overrides: Partial<Trip> = {}): Trip {
  return {
    id: 'trip-1',
    title: 'Выезд на Волгу',
    date: '2026-06-15',
    currency: 'RUB',
    status: 'active',
    joinCode: 'AB12CD',
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

function makeParticipant(overrides: Partial<Participant> = {}): Participant {
  return {
    id: 'p-1',
    tripId: 'trip-1',
    name: 'Иван',
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

function makeExpense(overrides: Partial<Expense> = {}): Expense {
  return {
    id: 'exp-1',
    tripId: 'trip-1',
    amountCents: 15000,
    payerId: 'p-1',
    participantIds: ['p-1', 'p-2'],
    category: 'bait',
    comment: 'Прикормка',
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

function makePayment(overrides: Partial<PaymentRecord> = {}): PaymentRecord {
  return {
    id: 'p-2__p-1',
    tripId: 'trip-1',
    fromId: 'p-2',
    toId: 'p-1',
    amountCents: 7500,
    paid: false,
    updatedAt: 1000,
    ...overrides,
  };
}

describe('localStore', () => {
  beforeEach(async () => {
    await resetDB();
  });

  it('saves, reads, updates, and soft-deletes trips with sorting', async () => {
    const activeOlder = makeTrip({
      id: 't-active-old',
      title: 'Ока',
      date: '2026-05-01',
      status: 'active',
      updatedAt: 100,
    });
    const activeNewer = makeTrip({
      id: 't-active-new',
      title: 'Волга',
      date: '2026-06-01',
      status: 'active',
      updatedAt: 200,
    });
    const activeSameDateNewerUpdate = makeTrip({
      id: 't-active-same-date',
      title: 'Дон',
      date: '2026-06-01',
      status: 'active',
      updatedAt: 300,
    });
    const completedLatest = makeTrip({
      id: 't-completed',
      title: 'Селигер',
      date: '2026-07-01',
      status: 'completed',
      updatedAt: 400,
    });
    const toDelete = makeTrip({
      id: 't-deleted',
      title: 'Удалённая',
      date: '2026-08-01',
      status: 'active',
      updatedAt: 500,
    });

    await saveTrip(completedLatest);
    await saveTrip(activeOlder);
    await saveTrip(activeNewer);
    await saveTrip(activeSameDateNewerUpdate);
    await saveTrip(toDelete);

    const loaded = await getTrip('t-active-new');
    expect(loaded).toEqual(activeNewer);
    expect(await getTrip('missing')).toBeNull();

    await saveTrip({ ...activeOlder, title: 'Ока (обновлено)', updatedAt: 150 });
    expect((await getTrip('t-active-old'))?.title).toBe('Ока (обновлено)');

    await softDeleteTrip('t-deleted', 999);
    const deletedTrip = await getTrip('t-deleted');
    expect(deletedTrip?.deleted).toBe(true);
    expect(deletedTrip?.updatedAt).toBe(999);

    const visibleTrips = await getTrips();
    expect(visibleTrips.map((t) => t.id)).toEqual([
      't-active-same-date',
      't-active-new',
      't-active-old',
      't-completed',
    ]);

    const allTrips = await getTrips({ includeDeleted: true });
    expect(allTrips.map((t) => t.id)).toContain('t-deleted');
    expect(allTrips).toHaveLength(5);
  });

  it('saves, reads, updates, and soft-deletes participants per trip', async () => {
    await saveParticipant(makeParticipant({ id: 'p-2', name: 'Пётр', createdAt: 200 }));
    await saveParticipant(makeParticipant({ id: 'p-1', name: 'Иван', createdAt: 100 }));
    await saveParticipant(makeParticipant({ id: 'p-other', tripId: 'trip-2', name: 'Сергей', createdAt: 50 }));

    expect((await getParticipant('p-1'))?.name).toBe('Иван');

    await softDeleteParticipant('p-2', 500);
    expect((await getParticipant('p-2'))?.deleted).toBe(true);

    const active = await getParticipantsByTrip('trip-1');
    expect(active.map((p) => p.id)).toEqual(['p-1']);

    const withDeleted = await getParticipantsByTrip('trip-1', { includeDeleted: true });
    expect(withDeleted.map((p) => p.id)).toEqual(['p-1', 'p-2']);
  });

  it('saves, reads, updates, and soft-deletes expenses per trip sorted newest first', async () => {
    await saveExpense(makeExpense({ id: 'e-1', createdAt: 100 }));
    await saveExpense(makeExpense({ id: 'e-2', createdAt: 300 }));
    await saveExpense(makeExpense({ id: 'e-3', createdAt: 200 }));

    expect((await getExpense('e-2'))?.amountCents).toBe(15000);

    await softDeleteExpense('e-3', 800);

    const active = await getExpensesByTrip('trip-1');
    expect(active.map((e) => e.id)).toEqual(['e-2', 'e-1']);

    const withDeleted = await getExpensesByTrip('trip-1', { includeDeleted: true });
    expect(withDeleted.map((e) => e.id)).toEqual(['e-2', 'e-3', 'e-1']);
  });

  it('saves and reads PaymentRecord entries per trip', async () => {
    const pay1 = makePayment({ id: 'p-2__p-1', paid: true, updatedAt: 100 });
    const pay2 = makePayment({ id: 'p-3__p-1', fromId: 'p-3', paid: false, updatedAt: 200 });
    const otherTripPay = makePayment({ id: 'p-4__p-5', tripId: 'trip-2', fromId: 'p-4', toId: 'p-5' });

    await savePayment(pay1);
    await savePayment(pay2);
    await savePayment(otherTripPay);

    expect(await getPayment('p-2__p-1')).toEqual(pay1);
    expect(await getPayment('nonexistent')).toBeNull();

    const list = await getPaymentsByTrip('trip-1');
    expect(list).toHaveLength(2);
    expect(list.map((p) => p.id).sort()).toEqual(['p-2__p-1', 'p-3__p-1']);
  });

  it('saves and loads full TripBundle and respects soft-deleted trips', async () => {
    const bundle: TripBundle = {
      trip: makeTrip({ id: 'trip-bundle' }),
      participants: [
        makeParticipant({ id: 'pb-1', tripId: 'trip-bundle', name: 'Иван', createdAt: 10 }),
        makeParticipant({ id: 'pb-2', tripId: 'trip-bundle', name: 'Олег', createdAt: 20 }),
        makeParticipant({ id: 'pb-del', tripId: 'trip-bundle', name: 'Удалён', createdAt: 30, deleted: true }),
      ],
      expenses: [
        makeExpense({ id: 'eb-1', tripId: 'trip-bundle', createdAt: 10 }),
        makeExpense({ id: 'eb-del', tripId: 'trip-bundle', createdAt: 20, deleted: true }),
      ],
      payments: [makePayment({ id: 'pb-2__pb-1', tripId: 'trip-bundle', fromId: 'pb-2', toId: 'pb-1', paid: true })],
    };

    await saveTripBundle(bundle);

    expect(await getTripBundle('unknown-trip')).toBeNull();

    const loaded = await getTripBundle('trip-bundle');
    expect(loaded).not.toBeNull();
    expect(loaded?.trip.title).toBe('Выезд на Волгу');
    expect(loaded?.participants.map((p) => p.id)).toEqual(['pb-1', 'pb-2']);
    expect(loaded?.expenses.map((e) => e.id)).toEqual(['eb-1']);
    expect(loaded?.payments).toHaveLength(1);

    await softDeleteTrip('trip-bundle', 900);
    expect(await getTripBundle('trip-bundle')).toBeNull();

    const deletedBundle = await getTripBundle('trip-bundle', { includeDeleted: true });
    expect(deletedBundle?.trip.deleted).toBe(true);
    expect(deletedBundle?.participants).toHaveLength(3);
    expect(deletedBundle?.expenses).toHaveLength(2);
  });

  it('persists AppSettings and returns defaults when unset', async () => {
    const initial = await getAppSettings();
    expect(initial).toEqual(DEFAULT_APP_SETTINGS);
    expect(initial).toEqual({ roundSettlements: true, theme: 'system' });

    await saveAppSettings({ roundSettlements: false, theme: 'dark' });
    expect(await getAppSettings()).toEqual({ roundSettlements: false, theme: 'dark' });
  });

  it('aggregates trip summaries in a single pass and excludes soft-deleted or unrelated records', async () => {
    expect(await getAllTripSummaries([])).toEqual({});

    const trip1 = makeTrip({ id: 'trip-1', title: 'Волга' });
    const trip2 = makeTrip({ id: 'trip-2', title: 'Ока' });
    const ignoredTrip = makeTrip({ id: 'trip-ignored', title: 'Незапрошенная' });

    await saveTrip(trip1);
    await saveTrip(trip2);
    await saveTrip(ignoredTrip);

    await saveParticipant(makeParticipant({ id: 'p1', tripId: 'trip-1', name: 'Иван' }));
    await saveParticipant(makeParticipant({ id: 'p2', tripId: 'trip-1', name: 'Пётр' }));
    await saveParticipant(
      makeParticipant({ id: 'p-del', tripId: 'trip-1', name: 'Удалён', deleted: true }),
    );
    await saveParticipant(
      makeParticipant({ id: 'p-other', tripId: 'trip-ignored', name: 'Чужой' }),
    );

    await saveExpense(makeExpense({ id: 'e1', tripId: 'trip-1', amountCents: 12000 }));
    await saveExpense(makeExpense({ id: 'e2', tripId: 'trip-1', amountCents: 8500 }));
    await saveExpense(
      makeExpense({ id: 'e-del', tripId: 'trip-1', amountCents: 50000, deleted: true }),
    );
    await saveExpense(
      makeExpense({ id: 'e-other', tripId: 'trip-ignored', amountCents: 99900 }),
    );

    const summaries = await getAllTripSummaries([trip1, trip2]);

    expect(summaries['trip-1']).toEqual({
      totalCents: 20500,
      participantCount: 2,
      participantNames: ['Иван', 'Пётр'],
    });
    expect(summaries['trip-2']).toEqual({
      totalCents: 0,
      participantCount: 0,
      participantNames: [],
    });
    expect(summaries['trip-ignored']).toBeUndefined();
  });
});
