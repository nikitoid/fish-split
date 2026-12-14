import { describe, expect, it } from 'vitest';
import { mergeEntityLists, mergeTripBundles } from '../../storage/merge';
import type { Expense, Participant, PaymentRecord, Trip, TripBundle } from '../../types';

function makeTrip(overrides: Partial<Trip> = {}): Trip {
  return {
    id: 'trip-1',
    title: 'Волга',
    date: '2026-06-15',
    currency: 'RUB',
    status: 'active',
    joinCode: 'AB12CD',
    ownerUid: 'uid-1',
    memberUids: ['uid-1'],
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
    amountCents: 10000,
    payerId: 'p-1',
    participantIds: ['p-1', 'p-2'],
    category: 'food',
    comment: 'Шашлык',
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
    amountCents: 5000,
    paid: false,
    updatedAt: 1000,
    ...overrides,
  };
}

describe('merge', () => {
  it('preserves independent expenses created on both devices without overwriting', () => {
    const localExp = makeExpense({ id: 'exp-local', comment: 'Наживка', updatedAt: 2000 });
    const remoteExp = makeExpense({ id: 'exp-remote', comment: 'Бензин', updatedAt: 2500 });

    const merged = mergeEntityLists([localExp], [remoteExp]);
    expect(merged).toHaveLength(2);
    expect(merged.map((e) => e.id).sort()).toEqual(['exp-local', 'exp-remote']);
  });

  it('resolves conflicting edits by LWW (newer updatedAt wins)', () => {
    const localNewer = makeExpense({ id: 'exp-1', amountCents: 25000, updatedAt: 3000 });
    const remoteOlder = makeExpense({ id: 'exp-1', amountCents: 15000, updatedAt: 2000 });

    expect(mergeEntityLists([localNewer], [remoteOlder])[0].amountCents).toBe(25000);

    const localOlder = makeExpense({ id: 'exp-1', amountCents: 12000, updatedAt: 1500 });
    const remoteNewer = makeExpense({ id: 'exp-1', amountCents: 18000, updatedAt: 2500 });

    expect(mergeEntityLists([localOlder], [remoteNewer])[0].amountCents).toBe(18000);
  });

  it('resolves soft-delete vs edit conflicts by updatedAt (and prefers deleted on exact tie)', () => {
    // Delete is newer -> deleted wins
    const localEdited = makeExpense({ id: 'exp-1', amountCents: 20000, updatedAt: 2000, deleted: false });
    const remoteDeleted = makeExpense({ id: 'exp-1', amountCents: 10000, updatedAt: 3000, deleted: true });
    expect(mergeEntityLists([localEdited], [remoteDeleted])[0].deleted).toBe(true);

    // Edit is newer -> edit wins
    const localDeleted = makeExpense({ id: 'exp-1', updatedAt: 2000, deleted: true });
    const remoteRestored = makeExpense({ id: 'exp-1', amountCents: 22000, updatedAt: 4000, deleted: false });
    const restored = mergeEntityLists([localDeleted], [remoteRestored])[0];
    expect(restored.deleted).toBe(false);
    expect(restored.amountCents).toBe(22000);

    // Exact tie -> deleted: true wins
    const tieLocalDeleted = makeExpense({ id: 'exp-2', updatedAt: 5000, deleted: true });
    const tieRemoteAlive = makeExpense({ id: 'exp-2', updatedAt: 5000, deleted: false });
    expect(mergeEntityLists([tieLocalDeleted], [tieRemoteAlive])[0].deleted).toBe(true);
  });

  it('merges full TripBundles including trip metadata, memberUids union, participants, expenses, and payments', () => {
    const localBundle: TripBundle = {
      trip: makeTrip({
        title: 'Волга (черновик)',
        updatedAt: 1000,
        memberUids: ['uid-1'],
      }),
      participants: [
        makeParticipant({ id: 'p-1', name: 'Иван', updatedAt: 1000 }),
        makeParticipant({ id: 'p-local', name: 'Алексей', updatedAt: 2000 }),
      ],
      expenses: [
        makeExpense({ id: 'exp-shared', amountCents: 10000, updatedAt: 1500 }),
        makeExpense({ id: 'exp-local', amountCents: 5000, updatedAt: 2000 }),
      ],
      payments: [
        makePayment({ id: 'p-2__p-1', paid: true, updatedAt: 3500 }),
      ],
    };

    const remoteBundle: TripBundle = {
      trip: makeTrip({
        title: 'Волга 2026',
        updatedAt: 2500,
        memberUids: ['uid-1', 'uid-2'],
      }),
      participants: [
        makeParticipant({ id: 'p-1', name: 'Иван К.', updatedAt: 1800 }),
        makeParticipant({ id: 'p-remote', name: 'Сергей', updatedAt: 2200 }),
      ],
      expenses: [
        makeExpense({ id: 'exp-shared', amountCents: 12000, updatedAt: 3000 }),
        makeExpense({ id: 'exp-remote', amountCents: 8000, updatedAt: 2100 }),
      ],
      payments: [
        makePayment({ id: 'p-2__p-1', paid: false, updatedAt: 1200 }),
      ],
    };

    const merged = mergeTripBundles(localBundle, remoteBundle);

    expect(merged.trip.title).toBe('Волга 2026');
    expect(merged.trip.memberUids).toEqual(['uid-1', 'uid-2']);
    expect(merged.participants.map((p) => p.id).sort()).toEqual(['p-1', 'p-local', 'p-remote']);
    expect(merged.participants.find((p) => p.id === 'p-1')?.name).toBe('Иван К.');
    expect(merged.expenses.map((e) => e.id).sort()).toEqual(['exp-local', 'exp-remote', 'exp-shared']);
    expect(merged.expenses.find((e) => e.id === 'exp-shared')?.amountCents).toBe(12000);
    expect(merged.payments[0].paid).toBe(true);
  });
});
