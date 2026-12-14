import { describe, expect, it } from 'vitest';
import {
  computeParticipantExpenseUpdates,
  getLockedExpenseIdsForParticipant,
  getSharedExpenseIds,
} from '../../domain/participantExpenses';
import type { Expense, Participant } from '../../types';

const PARTICIPANTS: Participant[] = [
  { id: 'p1', tripId: 't1', name: 'Иван', createdAt: 100, updatedAt: 100 },
  { id: 'p2', tripId: 't1', name: 'Пётр', createdAt: 101, updatedAt: 101 },
  { id: 'p3', tripId: 't1', name: 'Сергей', createdAt: 102, updatedAt: 102 },
  { id: 'p-del', tripId: 't1', name: 'Удалённый', createdAt: 103, updatedAt: 103, deleted: true },
];

const EXPENSES: Expense[] = [
  {
    id: 'e-shared',
    tripId: 't1',
    amountCents: 30000,
    payerId: 'p1',
    participantIds: ['p1', 'p2', 'p3'],
    category: 'food',
    comment: 'Шашлык',
    createdAt: 200,
    updatedAt: 200,
  },
  {
    id: 'e-partial',
    tripId: 't1',
    amountCents: 15000,
    payerId: 'p2',
    participantIds: ['p1', 'p2'],
    category: 'drinks',
    comment: 'Напитки',
    createdAt: 201,
    updatedAt: 201,
  },
  {
    id: 'e-solo-p3',
    tripId: 't1',
    amountCents: 10000,
    payerId: 'p3',
    participantIds: ['p3'],
    category: 'bait',
    comment: 'Воблер',
    createdAt: 202,
    updatedAt: 202,
  },
  {
    id: 'e-deleted',
    tripId: 't1',
    amountCents: 50000,
    payerId: 'p1',
    participantIds: ['p1', 'p2', 'p3'],
    category: 'other',
    comment: 'Удалённая трата',
    createdAt: 203,
    updatedAt: 203,
    deleted: true,
  },
];

describe('participantExpenses domain helpers', () => {
  it('getSharedExpenseIds returns only non-deleted expenses that include all active participants', () => {
    expect(getSharedExpenseIds(EXPENSES, PARTICIPANTS)).toEqual(['e-shared']);
    expect(getSharedExpenseIds(EXPENSES, [])).toEqual([]);
    expect(getSharedExpenseIds([], PARTICIPANTS)).toEqual([]);
  });

  it('getLockedExpenseIdsForParticipant finds expenses where participant is the sole active member', () => {
    const lockedForP3 = getLockedExpenseIdsForParticipant(EXPENSES, PARTICIPANTS, 'p3');
    expect(Array.from(lockedForP3)).toEqual(['e-solo-p3']);

    const lockedForP1 = getLockedExpenseIdsForParticipant(EXPENSES, PARTICIPANTS, 'p1');
    expect(Array.from(lockedForP1)).toEqual([]);
  });

  it('computeParticipantExpenseUpdates adds and removes participant while keeping order and protecting sole participant', () => {
    const updated = computeParticipantExpenseUpdates({
      expenses: EXPENSES,
      activeParticipants: PARTICIPANTS,
      participantId: 'p3',
      selectedExpenseIds: ['e-partial'],
      now: 999,
    });

    expect(updated).toHaveLength(2);

    const removedFromShared = updated.find((e) => e.id === 'e-shared');
    expect(removedFromShared?.participantIds).toEqual(['p1', 'p2']);
    expect(removedFromShared?.updatedAt).toBe(999);

    const addedToPartial = updated.find((e) => e.id === 'e-partial');
    expect(addedToPartial?.participantIds).toEqual(['p1', 'p2', 'p3']);
    expect(addedToPartial?.updatedAt).toBe(999);

    // e-solo-p3 cannot be emptied even though it was omitted from selectedExpenseIds
    expect(updated.find((e) => e.id === 'e-solo-p3')).toBeUndefined();
  });

  it('computeParticipantExpenseUpdates returns empty array when nothing changed', () => {
    const updated = computeParticipantExpenseUpdates({
      expenses: EXPENSES,
      activeParticipants: PARTICIPANTS,
      participantId: 'p3',
      selectedExpenseIds: ['e-shared', 'e-solo-p3'],
      now: 999,
    });

    expect(updated).toEqual([]);
  });
});
