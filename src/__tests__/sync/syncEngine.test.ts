import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Expense, Participant, Trip } from '../../types';
import { resetDB } from '../../storage/db';
import { getTripBundle, saveExpense, saveParticipant, saveTrip } from '../../storage/localStore';
import { enqueueOutbox, getPendingOutbox } from '../../storage/outbox';

const mocks = vi.hoisted(() => {
  const mockAuth = {
    currentUser: {
      uid: 'uid-local-1',
      isAnonymous: true,
      displayName: null,
      email: null,
    },
  };
  const mockDb = { type: 'firestore' };
  const mockApp = { name: '[DEFAULT]' };

  return {
    mockApp,
    mockAuth,
    mockDb,
    isFirebaseConfigured: vi.fn(() => true),
    getFirebaseServices: vi.fn(async (): Promise<{ app: unknown; auth: unknown; db: unknown } | null> => ({
      app: mockApp,
      auth: mockAuth,
      db: mockDb,
    })),
    resetFirebaseServicesForTests: vi.fn(),
    ensureAuthWithTimeout: vi.fn(async () => ({
      uid: 'uid-local-1',
      isAnonymous: true,
      displayName: null,
      email: null,
    })),
    doc: vi.fn((_db: unknown, ...segments: string[]) => ({
      path: segments.join('/'),
      id: segments[segments.length - 1],
    })),
    collection: vi.fn((_db: unknown, ...segments: string[]) => ({
      path: segments.join('/'),
    })),
    query: vi.fn((colRef: unknown, ...constraints: unknown[]) => ({ colRef, constraints })),
    where: vi.fn((field: string, op: string, value: unknown) => ({ field, op, value })),
    arrayUnion: vi.fn((...values: unknown[]) => ({ __arrayUnion: values })),
    setDoc: vi.fn(async (_ref: unknown, _data: unknown, _options?: unknown) => undefined),
    updateDoc: vi.fn(async (_ref: unknown, _data: unknown) => undefined),
    getDoc: vi.fn(),
    getDocs: vi.fn(),
    onSnapshot: vi.fn(() => () => {}),
  };
});

vi.mock('../../sync/firebaseConfig', () => ({
  isFirebaseConfigured: mocks.isFirebaseConfigured,
  getFirebaseServices: mocks.getFirebaseServices,
  resetFirebaseServicesForTests: mocks.resetFirebaseServicesForTests,
}));

vi.mock('../../sync/authService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../sync/authService')>();
  return {
    ...actual,
    ensureAuthWithTimeout: mocks.ensureAuthWithTimeout,
  };
});

vi.mock('firebase/firestore', () => ({
  doc: mocks.doc,
  collection: mocks.collection,
  query: mocks.query,
  where: mocks.where,
  arrayUnion: mocks.arrayUnion,
  setDoc: mocks.setDoc,
  updateDoc: mocks.updateDoc,
  getDoc: mocks.getDoc,
  getDocs: mocks.getDocs,
  onSnapshot: mocks.onSnapshot,
}));

import { createSyncEngine } from '../../sync/syncEngine';
import { resetFirebaseServicesForTests } from '../../sync/firebaseConfig';

function makeTrip(overrides: Partial<Trip> = {}): Trip {
  return {
    id: 'trip-1',
    title: 'Рыбалка на Оке',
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
    amountCents: 150000,
    payerId: 'p-1',
    participantIds: ['p-1'],
    category: 'bait',
    comment: 'Прикормка',
    createdAt: 1100,
    updatedAt: 1100,
    ...overrides,
  };
}

describe('syncEngine', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await resetDB();
    resetFirebaseServicesForTests();

    mocks.isFirebaseConfigured.mockReturnValue(true);
    mocks.getFirebaseServices.mockResolvedValue({
      app: mocks.mockApp,
      auth: mocks.mockAuth,
      db: mocks.mockDb,
    });
    mocks.ensureAuthWithTimeout.mockResolvedValue({
      uid: 'uid-local-1',
      isAnonymous: true,
      displayName: null,
      email: null,
    });
    mocks.setDoc.mockResolvedValue(undefined);
    mocks.updateDoc.mockResolvedValue(undefined);
  });

  it('transitions immediately to local without network calls when Firebase is not configured', async () => {
    mocks.isFirebaseConfigured.mockReturnValue(false);
    mocks.getFirebaseServices.mockResolvedValue(null);

    const statuses: string[] = [];
    const engine = createSyncEngine({
      isOnline: () => true,
      onStatusChange: (status) => statuses.push(status),
    });

    const result = await engine.syncNow();

    expect(result.status).toBe('local');
    expect(statuses).toContain('local');
    expect(mocks.ensureAuthWithTimeout).not.toHaveBeenCalled();
    expect(mocks.setDoc).not.toHaveBeenCalled();
  });

  it('stays pending without network calls when offline', async () => {
    const trip = makeTrip();
    await enqueueOutbox({
      tripId: trip.id,
      entityType: 'trip',
      entityId: trip.id,
      action: 'upsert',
      payload: trip,
    });

    const engine = createSyncEngine({
      isOnline: () => false,
    });

    const result = await engine.syncNow();

    expect(result.status).toBe('pending');
    expect(result.pendingCount).toBe(1);
    expect(mocks.ensureAuthWithTimeout).not.toHaveBeenCalled();
    expect(mocks.setDoc).not.toHaveBeenCalled();
    expect(await getPendingOutbox()).toHaveLength(1);
  });

  it('flushes Outbox operations to Firestore and clears them on success', async () => {
    const trip = makeTrip();
    const expense = makeExpense();

    await enqueueOutbox({
      tripId: trip.id,
      entityType: 'trip',
      entityId: trip.id,
      action: 'upsert',
      payload: trip,
      createdAt: 100,
    });
    await enqueueOutbox({
      tripId: trip.id,
      entityType: 'expense',
      entityId: expense.id,
      action: 'upsert',
      payload: expense,
      createdAt: 200,
    });

    const statuses: string[] = [];
    const engine = createSyncEngine({
      isOnline: () => true,
      onStatusChange: (s) => statuses.push(s),
    });

    const result = await engine.syncNow();

    expect(result.status).toBe('synced');
    expect(result.syncedCount).toBe(2);
    expect(result.pendingCount).toBe(0);
    expect(statuses[0]).toBe('syncing');
    expect(statuses[statuses.length - 1]).toBe('synced');

    expect(mocks.setDoc).toHaveBeenCalled();
    const paths = mocks.setDoc.mock.calls.map(
      (call) => (call[0] as unknown as { path: string }).path,
    );
    expect(paths).toContain('trips/trip-1');
    expect(paths).toContain('joinCodes/AB12CD');
    expect(paths).toContain('trips/trip-1/expenses/exp-1');
    expect(await getPendingOutbox()).toHaveLength(0);
  });

  it('keeps Outbox items and increments retryCount on Lie-Fi timeout without losing local data', async () => {
    const trip = makeTrip();
    await saveTrip(trip);
    await enqueueOutbox({
      tripId: trip.id,
      entityType: 'trip',
      entityId: trip.id,
      action: 'upsert',
      payload: trip,
    });

    mocks.setDoc.mockImplementation(() => new Promise(() => {}));

    const engine = createSyncEngine({
      isOnline: () => true,
      timeoutMs: 30,
    });

    const result = await engine.syncNow();

    expect(result.status).toBe('pending');
    expect(result.pendingCount).toBe(1);
    const pending = await getPendingOutbox();
    expect(pending).toHaveLength(1);
    expect(pending[0].retryCount).toBe(1);

    const savedBundle = await getTripBundle(trip.id);
    expect(savedBundle?.trip.title).toBe('Рыбалка на Оке');
  });

  it('sets error status and increments retryCount when Firestore rejects with an error', async () => {
    const trip = makeTrip();
    await saveTrip(trip);
    await enqueueOutbox({
      tripId: trip.id,
      entityType: 'trip',
      entityId: trip.id,
      action: 'upsert',
      payload: trip,
    });

    mocks.setDoc.mockRejectedValue(new Error('Permission denied or network failure'));

    const engine = createSyncEngine({
      isOnline: () => true,
      timeoutMs: 100,
    });

    const result = await engine.syncNow();

    expect(result.status).toBe('error');
    expect(result.pendingCount).toBe(1);
    const pending = await getPendingOutbox();
    expect(pending).toHaveLength(1);
    expect(pending[0].retryCount).toBe(1);
  });

  it('joinTripByCode normalizes code, adds uid to memberUids, fetches remote bundle, and merges with local data', async () => {
    // Локально уже есть черновая копия поездки и офлайн-трата от текущего пользователя
    const localTrip = makeTrip({
      id: 'trip-join-1',
      joinCode: 'AB12CD',
      updatedAt: 1000,
      memberUids: ['owner-uid'],
    });
    const localParticipant = makeParticipant({
      id: 'p-local',
      tripId: 'trip-join-1',
      name: 'Никита',
    });
    const localExpense = makeExpense({
      id: 'exp-local',
      tripId: 'trip-join-1',
      payerId: 'p-local',
      participantIds: ['p-local'],
      comment: 'Бензин (офлайн)',
    });
    await saveTrip(localTrip);
    await saveParticipant(localParticipant);
    await saveExpense(localExpense);

    const remoteTrip = makeTrip({
      id: 'trip-join-1',
      joinCode: 'AB12CD',
      ownerUid: 'owner-uid',
      memberUids: ['owner-uid', 'uid-local-1'],
      updatedAt: 2000,
    });
    const remoteParticipant = makeParticipant({
      id: 'p-remote',
      tripId: 'trip-join-1',
      name: 'Сергей',
    });
    const remoteExpense = makeExpense({
      id: 'exp-remote',
      tripId: 'trip-join-1',
      payerId: 'p-remote',
      participantIds: ['p-remote'],
      comment: 'Шашлык',
    });

    mocks.getDoc.mockImplementation(async (docRef: { path: string }) => {
      if (docRef.path === 'joinCodes/AB12CD') {
        return {
          exists: () => true,
          id: 'AB12CD',
          data: () => ({ tripId: 'trip-join-1' }),
        };
      }
      if (docRef.path === 'trips/trip-join-1') {
        return {
          exists: () => true,
          id: 'trip-join-1',
          data: () => remoteTrip,
        };
      }
      return { exists: () => false, id: 'missing', data: () => undefined };
    });

    mocks.getDocs.mockImplementation(async (colRef: { path: string }) => {
      if (colRef.path === 'trips/trip-join-1/participants') {
        return {
          docs: [{ id: remoteParticipant.id, data: () => remoteParticipant }],
        };
      }
      if (colRef.path === 'trips/trip-join-1/expenses') {
        return {
          docs: [{ id: remoteExpense.id, data: () => remoteExpense }],
        };
      }
      return { docs: [] };
    });

    const onDataChanged = vi.fn();
    const engine = createSyncEngine({
      isOnline: () => true,
      timeoutMs: 100,
      onDataChanged,
    });

    const joined = await engine.joinTripByCode('  ab12cd  ');

    expect(joined.tripId).toBe('trip-join-1');
    expect(mocks.updateDoc).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'trips/trip-join-1' }),
      expect.objectContaining({
        memberUids: { __arrayUnion: ['uid-local-1'] },
      }),
    );

    const merged = await getTripBundle('trip-join-1');
    expect(merged).not.toBeNull();
    expect(merged!.trip.memberUids).toEqual(
      expect.arrayContaining(['owner-uid', 'uid-local-1']),
    );
    expect(merged!.participants.map((p) => p.id)).toEqual(
      expect.arrayContaining(['p-local', 'p-remote']),
    );
    expect(merged!.expenses.map((e) => e.id)).toEqual(
      expect.arrayContaining(['exp-local', 'exp-remote']),
    );
    expect(onDataChanged).toHaveBeenCalledWith('trip-join-1');
  });
});
