import { act, render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFullExport, parseBackupJson, serializeBackup } from '../../storage/backup';
import { resetDB } from '../../storage/db';
import { recordFriends } from '../../storage/friendsBook';
import {
  getAppSettings,
  getExpense,
  getParticipant,
  getPaymentsByTrip,
  getTrip,
  getTripBundle,
  saveAppSettings,
  saveParticipant,
  saveTrip,
} from '../../storage/localStore';
import { getPendingOutbox, removeOutboxItems } from '../../storage/outbox';
import {
  AppProvider,
  useApp,
  useAppActions,
  useAppData,
  useSyncState,
  type AppActionsContextValue,
  type AppContextValue,
  type AppDataContextValue,
  type SyncContextValue,
} from '../../store/AppContext';
import * as firebaseConfig from '../../sync/firebaseConfig';
import { THEME_STORAGE_KEY } from '../../store/theme';
import type { SyncEngine } from '../../sync/syncEngine';
import type { Participant, Trip } from '../../types';

function renderWithAppProvider() {
  let latestContext: AppContextValue | null = null;

  function Harness() {
    latestContext = useApp();
    return (
      <div data-testid="app-state">
        {latestContext.isLoading ? 'loading' : 'ready'}
      </div>
    );
  }

  const rendered = render(
    <AppProvider>
      <Harness />
    </AppProvider>,
  );

  function getCtx(): AppContextValue {
    if (!latestContext) {
      throw new Error('AppContext is not initialized');
    }
    return latestContext;
  }

  return {
    ...rendered,
    getCtx,
    waitUntilReady: async () => {
      await waitFor(() => {
        expect(getCtx().isLoading).toBe(false);
      });
    },
  };
}

describe('AppContext', () => {
  beforeEach(async () => {
    await resetDB();
    firebaseConfig.resetFirebaseServicesForTests();
    document.documentElement.classList.remove('dark');
    window.localStorage.removeItem(THEME_STORAGE_KEY);
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      writable: true,
      value: true,
    });
    vi.restoreAllMocks();
    vi.spyOn(firebaseConfig, 'isFirebaseConfigured').mockReturnValue(false);
  });

  it('hydrates trips, settings, and friend suggestions from localStore on startup', async () => {
    const existingTrip: Trip = {
      id: 'trip-1',
      title: 'Озеро Селигер',
      date: '2026-06-15',
      currency: 'RUB',
      status: 'active',
      joinCode: 'AB12CD',
      createdAt: 1000,
      updatedAt: 1000,
    };
    const participant: Participant = {
      id: 'p-1',
      tripId: 'trip-1',
      name: 'Иван',
      createdAt: 1000,
      updatedAt: 1000,
    };

    await saveTrip(existingTrip);
    await saveParticipant(participant);
    await saveAppSettings({ roundSettlements: false, theme: 'dark' });
    await recordFriends(['Иван', 'Пётр'], 2000);

    const { getCtx, waitUntilReady } = renderWithAppProvider();
    await waitUntilReady();

    expect(getCtx().trips).toHaveLength(1);
    expect(getCtx().trips[0].title).toBe('Озеро Селигер');
    expect(getCtx().tripSummaries['trip-1']?.participantNames).toEqual(['Иван']);
    expect(getCtx().settings).toEqual({ roundSettlements: false, theme: 'dark' });
    expect(getCtx().friendSuggestions.map((item) => item.name)).toEqual(['Иван', 'Пётр']);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
  });

  it('initializes settings.theme synchronously from cached localStorage before hydration and keeps it synced', async () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');

    const { getCtx, waitUntilReady } = renderWithAppProvider();
    expect(getCtx().settings.theme).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    await waitUntilReady();
    // IndexedDB has no saved settings yet, so hydrate() resolves to DEFAULT_APP_SETTINGS ('system') and syncs cache
    expect(getCtx().settings.theme).toBe('system');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('system');

    await act(async () => {
      await getCtx().updateSettings({ theme: 'light' });
    });
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('creates trip optimistically in local mode, writes to localStore, outbox, and friendsBook', async () => {
    const { getCtx, waitUntilReady } = renderWithAppProvider();
    await waitUntilReady();

    let createdTripId = '';
    await act(async () => {
      const trip = await getCtx().createTrip({
        title: 'Выезд на Волгу',
        currency: 'RUB',
        participantNames: ['Иван', 'Пётр'],
      });
      createdTripId = trip.id;
    });

    const ctx = getCtx();
    expect(ctx.syncStatus).toBe('local');
    expect(ctx.activeTripId).toBe(createdTripId);
    expect(ctx.trips).toHaveLength(1);
    expect(ctx.trips[0].title).toBe('Выезд на Волгу');
    expect(ctx.trips[0].joinCode).toMatch(/^[A-Z0-9]{6}$/);
    expect(ctx.activeBundle?.participants.map((p) => p.name)).toEqual(['Иван', 'Пётр']);
    expect(ctx.tripSummaries[createdTripId]?.participantNames).toEqual(['Иван', 'Пётр']);
    expect(ctx.friendSuggestions.map((f) => f.name)).toEqual(['Иван', 'Пётр']);

    const storedBundle = await getTripBundle(createdTripId);
    expect(storedBundle?.trip.title).toBe('Выезд на Волгу');
    expect(storedBundle?.participants).toHaveLength(2);

    const outbox = await getPendingOutbox();
    expect(outbox).toHaveLength(3);
    expect(outbox.filter((op) => op.entityType === 'trip' && op.action === 'upsert')).toHaveLength(1);
    expect(outbox.filter((op) => op.entityType === 'participant' && op.action === 'upsert')).toHaveLength(2);
    expect(ctx.pendingCount).toBe(3);
  });

  it('optimistically adds, updates, and soft-deletes expenses and resolves empty comment to category label', async () => {
    const { getCtx, waitUntilReady } = renderWithAppProvider();
    await waitUntilReady();

    await act(async () => {
      await getCtx().createTrip({
        title: 'Дон',
        currency: 'RUB',
        participantNames: ['Иван', 'Пётр'],
      });
    });

    const participants = getCtx().activeBundle!.participants;
    const ivan = participants[0];
    const petr = participants[1];

    let expenseId = '';
    await act(async () => {
      const expense = await getCtx().addExpense({
        amountCents: 150000,
        payerId: ivan.id,
        participantIds: [ivan.id, petr.id],
        category: 'drinks',
        comment: '   ',
      });
      expenseId = expense.id;
    });

    expect(getCtx().activeBundle?.expenses).toHaveLength(1);
    expect(getCtx().activeBundle?.expenses[0].comment).toBe('Пиво и напитки');

    await act(async () => {
      await getCtx().updateExpense({
        id: expenseId,
        amountCents: 200000,
        payerId: petr.id,
        participantIds: [petr.id],
        category: 'food',
        comment: '',
      });
    });

    const updated = getCtx().activeBundle?.expenses[0];
    expect(updated?.amountCents).toBe(200000);
    expect(updated?.payerId).toBe(petr.id);
    expect(updated?.participantIds).toEqual([petr.id]);
    expect(updated?.comment).toBe('Еда и шашлык');

    const storedAfterUpdate = await getExpense(expenseId);
    expect(storedAfterUpdate?.amountCents).toBe(200000);

    await act(async () => {
      await getCtx().deleteExpense(expenseId);
    });

    expect(getCtx().activeBundle?.expenses).toHaveLength(0);
    const storedDeleted = await getExpense(expenseId);
    expect(storedDeleted?.deleted).toBe(true);

    const outbox = await getPendingOutbox();
    const expenseOps = outbox.filter((op) => op.entityType === 'expense' && op.entityId === expenseId);
    expect(expenseOps).toHaveLength(1);
    expect(expenseOps[0].action).toBe('delete');
  });

  it('protects participants involved in expenses and the last remaining participant from removal', async () => {
    const { getCtx, waitUntilReady } = renderWithAppProvider();
    await waitUntilReady();

    await act(async () => {
      await getCtx().createTrip({
        title: 'Рыбинка',
        currency: 'RUB',
        participantNames: ['Иван', 'Пётр'],
      });
    });

    await act(async () => {
      await getCtx().addParticipant('Сергей');
    });

    expect(getCtx().activeBundle?.participants.map((p) => p.name)).toEqual([
      'Иван',
      'Пётр',
      'Сергей',
    ]);
    const tripId = getCtx().activeTripId!;
    expect(getCtx().tripSummaries[tripId]?.participantNames).toEqual([
      'Иван',
      'Пётр',
      'Сергей',
    ]);
    expect(getCtx().friendSuggestions.some((f) => f.name === 'Сергей')).toBe(true);

    const [ivan, petr, sergey] = getCtx().activeBundle!.participants;

    await act(async () => {
      await getCtx().addExpense({
        amountCents: 50000,
        payerId: ivan.id,
        participantIds: [ivan.id, petr.id],
        category: 'bait',
        comment: 'Мотыль',
      });
    });

    await expect(
      act(async () => {
        await getCtx().removeParticipant(ivan.id);
      }),
    ).rejects.toThrow();

    await expect(
      act(async () => {
        await getCtx().removeParticipant(petr.id);
      }),
    ).rejects.toThrow();

    await act(async () => {
      await getCtx().removeParticipant(sergey.id);
    });

    expect(getCtx().activeBundle?.participants.map((p) => p.name)).toEqual(['Иван', 'Пётр']);
    expect(getCtx().tripSummaries[tripId]?.participantNames).toEqual(['Иван', 'Пётр']);
    const deletedSergey = await getParticipant(sergey.id);
    expect(deletedSergey?.deleted).toBe(true);

    const expenseId = getCtx().activeBundle!.expenses[0].id;
    await act(async () => {
      await getCtx().deleteExpense(expenseId);
    });

    await act(async () => {
      await getCtx().removeParticipant(petr.id);
    });

    await expect(
      act(async () => {
        await getCtx().removeParticipant(ivan.id);
      }),
    ).rejects.toThrow();
  });

  it('toggles payment status optimistically and persists to localStore and outbox', async () => {
    const { getCtx, waitUntilReady } = renderWithAppProvider();
    await waitUntilReady();

    let tripId = '';
    await act(async () => {
      const trip = await getCtx().createTrip({
        title: 'Кама',
        currency: 'RUB',
        participantNames: ['Иван', 'Пётр'],
      });
      tripId = trip.id;
    });

    const [ivan, petr] = getCtx().activeBundle!.participants;

    await act(async () => {
      await getCtx().togglePaymentStatus({
        fromId: petr.id,
        toId: ivan.id,
        amountCents: 25000,
      });
    });

    expect(getCtx().activeBundle?.payments).toHaveLength(1);
    expect(getCtx().activeBundle?.payments[0].paid).toBe(true);
    expect(getCtx().activeBundle?.payments[0].amountCents).toBe(25000);

    let storedPayments = await getPaymentsByTrip(tripId);
    expect(storedPayments).toHaveLength(1);
    expect(storedPayments[0].paid).toBe(true);

    await act(async () => {
      await getCtx().togglePaymentStatus({
        fromId: petr.id,
        toId: ivan.id,
        amountCents: 25000,
      });
    });

    expect(getCtx().activeBundle?.payments[0].paid).toBe(false);
    storedPayments = await getPaymentsByTrip(tripId);
    expect(storedPayments[0].paid).toBe(false);

    const outbox = await getPendingOutbox();
    expect(outbox.some((op) => op.entityType === 'payment' && op.action === 'upsert')).toBe(true);
  });

  it('updates settings immediately, applies theme class, and updates trip status / deletes trip', async () => {
    const { getCtx, waitUntilReady } = renderWithAppProvider();
    await waitUntilReady();

    await act(async () => {
      await getCtx().updateSettings({ roundSettlements: false, theme: 'dark' });
    });

    expect(getCtx().settings).toEqual({ roundSettlements: false, theme: 'dark' });
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(await getAppSettings()).toEqual({ roundSettlements: false, theme: 'dark' });

    await act(async () => {
      await getCtx().updateSettings({ theme: 'light' });
    });

    expect(getCtx().settings).toEqual({ roundSettlements: false, theme: 'light' });
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    let tripId = '';
    await act(async () => {
      const trip = await getCtx().createTrip({
        title: 'Ахтуба',
        currency: 'RUB',
        participantNames: ['Иван', 'Пётр'],
      });
      tripId = trip.id;
    });

    await act(async () => {
      await getCtx().updateTripStatus(tripId, 'completed');
    });

    expect(getCtx().trips[0].status).toBe('completed');
    expect(getCtx().activeBundle?.trip.status).toBe('completed');
    expect((await getTrip(tripId))?.status).toBe('completed');

    await act(async () => {
      await getCtx().deleteTrip(tripId);
    });

    expect(getCtx().trips).toHaveLength(0);
    expect(getCtx().activeTripId).toBeNull();
    expect(getCtx().activeBundle).toBeNull();
    expect((await getTrip(tripId))?.deleted).toBe(true);

    const outbox = await getPendingOutbox();
    const tripOutbox = outbox.filter((op) => op.tripId === tripId);
    expect(tripOutbox).toHaveLength(1);
    expect(tripOutbox[0]).toMatchObject({
      entityType: 'trip',
      entityId: tripId,
      action: 'delete',
    });
  });

  it('exports single trip and full backup, and imports with LWW merging, friends, and settings', async () => {
    const { getCtx, waitUntilReady } = renderWithAppProvider();
    await waitUntilReady();

    let tripId = '';
    await act(async () => {
      const trip = await getCtx().createTrip({
        title: 'Озеро Ильмень',
        currency: 'RUB',
        participantNames: ['Иван', 'Пётр'],
      });
      tripId = trip.id;
    });

    const [ivan, petr] = getCtx().activeBundle!.participants;
    await act(async () => {
      await getCtx().addExpense({
        amountCents: 120000,
        payerId: ivan.id,
        participantIds: [ivan.id, petr.id],
        category: 'food',
        comment: 'Уха',
      });
    });

    const singleExport = await getCtx().exportTrip(tripId);
    expect(singleExport.filename).toMatch(/^fishsplit-trip-ozero-ilmen-.*\.json$/);
    const parsedSingle = parseBackupJson(singleExport.json);
    expect(parsedSingle.scope).toBe('trip');

    const fullExport = await getCtx().exportAllData();
    expect(fullExport.tripCount).toBe(1);
    expect(fullExport.filename).toMatch(/^fishsplit-backup-.*\.json$/);
    const parsedFull = parseBackupJson(fullExport.json);
    expect(parsedFull.scope).toBe('all');

    const newerExistingTrip = {
      ...getCtx().activeBundle!.trip,
      title: 'Озеро Ильмень (обновлено)',
      updatedAt: Date.now() + 10_000,
    };
    const mergedExistingBundle = {
      ...getCtx().activeBundle!,
      trip: newerExistingTrip,
    };

    const brandNewBundle = {
      trip: {
        id: 'imported-trip-2',
        title: 'Ладога',
        date: '2026-09-01',
        currency: 'RUB' as const,
        status: 'completed' as const,
        joinCode: 'LDG999',
        createdAt: 5000,
        updatedAt: 5000,
      },
      participants: [
        { id: 'imp-p1', tripId: 'imported-trip-2', name: 'Алексей', createdAt: 5000, updatedAt: 5000 },
      ],
      expenses: [],
      payments: [],
    };

    const importJson = serializeBackup(
      createFullExport({
        trips: [mergedExistingBundle, brandNewBundle],
        friends: [{ name: 'Алексей', lastUsedAt: 6000, usageCount: 4 }],
        settings: { roundSettlements: false, theme: 'dark' },
      }),
    );

    let importResult: Awaited<ReturnType<AppContextValue['importBackupJson']>> | undefined;
    await act(async () => {
      importResult = await getCtx().importBackupJson(importJson);
    });

    expect(importResult).toMatchObject({
      scope: 'all',
      addedTrips: 1,
      mergedTrips: 1,
      totalTrips: 2,
      settingsApplied: true,
    });
    expect(getCtx().trips).toHaveLength(2);
    expect(getCtx().activeBundle?.trip.title).toBe('Озеро Ильмень (обновлено)');
    expect(getCtx().settings).toEqual({ roundSettlements: false, theme: 'dark' });
    expect(getCtx().friendSuggestions.some((f) => f.name === 'Алексей')).toBe(true);
  });

  it('isolates SyncContext updates from AppDataContext and AppActionsContext consumers', async () => {
    const mockSyncEngine: SyncEngine = {
      getStatus: () => 'local',
      syncNow: vi.fn(async () => ({
        status: 'local' as const,
        syncedCount: 0,
        pendingCount: 3,
      })),
      joinTripByCode: vi.fn(),
      subscribeTrip: vi.fn(() => () => {}),
      subscribeUserTripsList: vi.fn(() => () => {}),
      stopAllSubscriptions: vi.fn(),
    };

    let dataRenders = 0;
    let syncRenders = 0;
    let actionsRenders = 0;
    let latestData: AppDataContextValue | null = null;
    let latestSync: SyncContextValue | null = null;
    let latestActions: AppActionsContextValue | null = null;

    function getData(): AppDataContextValue {
      if (!latestData) {
        throw new Error('AppDataContext is not initialized');
      }
      return latestData;
    }

    function getSync(): SyncContextValue {
      if (!latestSync) {
        throw new Error('SyncContext is not initialized');
      }
      return latestSync;
    }

    function getActions(): AppActionsContextValue {
      if (!latestActions) {
        throw new Error('AppActionsContext is not initialized');
      }
      return latestActions;
    }

    function DataConsumer() {
      dataRenders += 1;
      latestData = useAppData();
      return <div data-testid="data-consumer">{latestData.isLoading ? 'loading' : 'ready'}</div>;
    }

    function SyncConsumer() {
      syncRenders += 1;
      latestSync = useSyncState();
      return (
        <div data-testid="sync-consumer">
          {latestSync.syncStatus}:{latestSync.pendingCount}:{String(latestSync.isOnline)}
        </div>
      );
    }

    function ActionsConsumer() {
      actionsRenders += 1;
      latestActions = useAppActions();
      return <div data-testid="actions-consumer">actions</div>;
    }

    render(
      <AppProvider syncEngine={mockSyncEngine}>
        <DataConsumer />
        <SyncConsumer />
        <ActionsConsumer />
      </AppProvider>,
    );

    await waitFor(() => {
      expect(getData().isLoading).toBe(false);
    });

    const dataRendersBeforeSync = dataRenders;
    const syncRendersBeforeSync = syncRenders;
    const actionsRendersBeforeSync = actionsRenders;
    const actionsRefBefore = getActions();

    await act(async () => {
      await getActions().syncNow();
    });

    expect(getSync().pendingCount).toBe(3);
    expect(syncRenders).toBeGreaterThan(syncRendersBeforeSync);
    expect(dataRenders).toBe(dataRendersBeforeSync);
    expect(actionsRenders).toBe(actionsRendersBeforeSync);
    expect(getActions()).toBe(actionsRefBefore);

    const syncRendersBeforeOffline = syncRenders;
    act(() => {
      Object.defineProperty(navigator, 'onLine', {
        configurable: true,
        writable: true,
        value: false,
      });
      window.dispatchEvent(new Event('offline'));
    });

    expect(getSync().isOnline).toBe(false);
    expect(syncRenders).toBeGreaterThan(syncRendersBeforeOffline);
    expect(dataRenders).toBe(dataRendersBeforeSync);
    expect(actionsRenders).toBe(actionsRendersBeforeSync);
    expect(getActions()).toBe(actionsRefBefore);
  });

  it('adds participant into shared expenses only when includeInSharedExpenses is true and preserves FIFO outbox order', async () => {
    const { getCtx, waitUntilReady } = renderWithAppProvider();
    await waitUntilReady();

    await act(async () => {
      await getCtx().createTrip({
        title: 'Ока',
        currency: 'RUB',
        participantNames: ['Иван', 'Пётр', 'Сергей'],
      });
    });

    const [ivan, petr, sergey] = getCtx().activeBundle!.participants;

    let sharedExpenseId = '';
    let partialExpenseId = '';
    await act(async () => {
      const shared = await getCtx().addExpense({
        amountCents: 300000,
        payerId: ivan.id,
        participantIds: [ivan.id, petr.id, sergey.id],
        category: 'food',
        comment: 'Общий шашлык',
      });
      sharedExpenseId = shared.id;

      const partial = await getCtx().addExpense({
        amountCents: 100000,
        payerId: petr.id,
        participantIds: [ivan.id, petr.id],
        category: 'drinks',
        comment: 'На двоих',
      });
      partialExpenseId = partial.id;
    });

    const existingOutbox = await getPendingOutbox();
    await removeOutboxItems(existingOutbox.map((op) => op.id));

    let alexeyId = '';
    await act(async () => {
      const alexey = await getCtx().addParticipant('Алексей', {
        includeInSharedExpenses: true,
      });
      alexeyId = alexey.id;
    });

    const bundle = getCtx().activeBundle!;
    const sharedAfter = bundle.expenses.find((e) => e.id === sharedExpenseId)!;
    const partialAfter = bundle.expenses.find((e) => e.id === partialExpenseId)!;

    expect(sharedAfter.participantIds).toEqual([ivan.id, petr.id, sergey.id, alexeyId]);
    expect(partialAfter.participantIds).toEqual([ivan.id, petr.id]);

    const storedShared = await getExpense(sharedExpenseId);
    expect(storedShared?.participantIds).toEqual([ivan.id, petr.id, sergey.id, alexeyId]);

    const outbox = await getPendingOutbox();
    const participantOpIndex = outbox.findIndex(
      (op) => op.entityType === 'participant' && op.entityId === alexeyId,
    );
    const expenseOpIndex = outbox.findIndex(
      (op) => op.entityType === 'expense' && op.entityId === sharedExpenseId,
    );
    expect(participantOpIndex).toBeGreaterThanOrEqual(0);
    expect(expenseOpIndex).toBeGreaterThan(participantOpIndex);
  });

  it('bulk-updates participant expense participation and protects sole-participant expenses', async () => {
    const { getCtx, waitUntilReady } = renderWithAppProvider();
    await waitUntilReady();

    await act(async () => {
      await getCtx().createTrip({
        title: 'Ладога',
        currency: 'RUB',
        participantNames: ['Иван', 'Пётр'],
      });
    });

    const [ivan, petr] = getCtx().activeBundle!.participants;

    let sharedId = '';
    let soloPetrId = '';
    await act(async () => {
      const shared = await getCtx().addExpense({
        amountCents: 200000,
        payerId: ivan.id,
        participantIds: [ivan.id, petr.id],
        category: 'fuel',
        comment: 'Бензин',
      });
      sharedId = shared.id;

      const solo = await getCtx().addExpense({
        amountCents: 50000,
        payerId: petr.id,
        participantIds: [petr.id],
        category: 'bait',
        comment: 'Блесна',
      });
      soloPetrId = solo.id;
    });

    let changedCount = 0;
    await act(async () => {
      changedCount = await getCtx().updateParticipantExpenses(petr.id, []);
    });

    expect(changedCount).toBe(1);

    const storedShared = await getExpense(sharedId);
    const storedSolo = await getExpense(soloPetrId);
    expect(storedShared?.participantIds).toEqual([ivan.id]);
    expect(storedSolo?.participantIds).toEqual([petr.id]);

    const outbox = await getPendingOutbox();
    expect(outbox.some((op) => op.entityType === 'expense' && op.entityId === sharedId)).toBe(true);
  });
});
