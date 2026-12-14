import type { Unsubscribe } from 'firebase/firestore';
import { getTrip, getTripBundle, saveTrip, saveTripBundle } from '../storage/localStore';
import { mergeTrip, mergeTripBundles } from '../storage/merge';
import {
  getPendingOutbox,
  markOutboxRetry,
  removeOutboxItems,
} from '../storage/outbox';
import type { SyncStatus, Trip, TripBundle } from '../types';
import { ensureAuthWithTimeout, TimeoutError } from './authService';
import { getFirebaseServices, isFirebaseConfigured } from './firebaseConfig';
import {
  addMemberToTrip,
  DEFAULT_SYNC_TIMEOUT_MS,
  fetchTripBundleFromCloud,
  lookupTripIdByJoinCode,
  normalizeJoinCode,
  pushOutboxOperation,
  subscribeToTripBundle,
  subscribeToUserTrips,
} from './firestoreSync';

export interface SyncEngineOptions {
  isOnline?: () => boolean;
  timeoutMs?: number;
  onStatusChange?: (status: SyncStatus, pendingCount: number) => void;
  onDataChanged?: (tripId?: string) => void;
}

export interface SyncResult {
  status: SyncStatus;
  syncedCount: number;
  pendingCount: number;
  error?: string;
}

export interface JoinTripResult {
  tripId: string;
  bundle: TripBundle;
}

export interface SyncEngine {
  getStatus: () => SyncStatus;
  syncNow: () => Promise<SyncResult>;
  joinTripByCode: (code: string) => Promise<JoinTripResult>;
  subscribeTrip: (tripId: string, onMerged?: (bundle: TripBundle) => void) => () => void;
  subscribeUserTripsList: (onMerged?: (trips: Trip[]) => void) => () => void;
  stopAllSubscriptions: () => void;
}

/** Computes SyncStatus from configuration, network state, active sync flag, and queue size. */
export function computeSyncStatus(params: {
  configured: boolean;
  online: boolean;
  syncing: boolean;
  pendingCount: number;
  hasError?: boolean;
}): SyncStatus {
  if (!params.configured) {
    return 'local';
  }
  if (params.syncing) {
    return 'syncing';
  }
  if (!params.online) {
    return 'pending';
  }
  if (params.hasError) {
    return 'error';
  }
  if (params.pendingCount > 0) {
    return 'pending';
  }
  return 'synced';
}

function defaultIsOnline(): boolean {
  if (typeof navigator === 'undefined') {
    return true;
  }
  return navigator.onLine;
}

/** Creates the Local-First sync orchestrator with Outbox flushing and Lie-Fi protection. */
export function createSyncEngine(options: SyncEngineOptions = {}): SyncEngine {
  const checkOnline = options.isOnline ?? defaultIsOnline;
  const timeoutMs = options.timeoutMs ?? DEFAULT_SYNC_TIMEOUT_MS;

  let currentStatus: SyncStatus = isFirebaseConfigured() ? 'pending' : 'local';
  let syncInFlight: Promise<SyncResult> | null = null;
  const activeSubscriptions = new Set<Unsubscribe>();

  function setStatus(status: SyncStatus, pendingCount: number): void {
    currentStatus = status;
    options.onStatusChange?.(status, pendingCount);
  }

  async function runSync(): Promise<SyncResult> {
    const pending = await getPendingOutbox();

    if (!isFirebaseConfigured()) {
      setStatus('local', pending.length);
      return {
        status: 'local',
        syncedCount: 0,
        pendingCount: pending.length,
      };
    }

    const services = await getFirebaseServices();
    if (!services) {
      setStatus('local', pending.length);
      return {
        status: 'local',
        syncedCount: 0,
        pendingCount: pending.length,
      };
    }

    if (!checkOnline()) {
      setStatus('pending', pending.length);
      return {
        status: 'pending',
        syncedCount: 0,
        pendingCount: pending.length,
      };
    }

    setStatus('syncing', pending.length);

    const user = await ensureAuthWithTimeout({
      auth: services.auth,
      timeoutMs,
    });
    if (!user) {
      setStatus('pending', pending.length);
      return {
        status: 'pending',
        syncedCount: 0,
        pendingCount: pending.length,
      };
    }

    if (pending.length === 0) {
      setStatus('synced', 0);
      return {
        status: 'synced',
        syncedCount: 0,
        pendingCount: 0,
      };
    }

    const succeededIds: string[] = [];
    let hadTimeout = false;
    let hadError = false;
    let lastErrorMessage: string | undefined;

    for (const operation of pending) {
      try {
        await pushOutboxOperation(services.db, operation, user.uid, timeoutMs);
        succeededIds.push(operation.id);
      } catch (error) {
        await markOutboxRetry(operation.id);
        if (error instanceof TimeoutError) {
          hadTimeout = true;
          lastErrorMessage = error.message;
          break;
        }
        hadError = true;
        lastErrorMessage =
          error instanceof Error ? error.message : 'Ошибка синхронизации';
      }
    }

    if (succeededIds.length > 0) {
      await removeOutboxItems(succeededIds);
    }

    const remaining = await getPendingOutbox();
    const nextStatus: SyncStatus =
      remaining.length === 0 && !hadTimeout && !hadError
        ? 'synced'
        : hadError
          ? 'error'
          : 'pending';

    setStatus(nextStatus, remaining.length);
    return {
      status: nextStatus,
      syncedCount: succeededIds.length,
      pendingCount: remaining.length,
      error: lastErrorMessage,
    };
  }

  async function syncNow(): Promise<SyncResult> {
    if (syncInFlight) {
      return syncInFlight;
    }
    syncInFlight = runSync().finally(() => {
      syncInFlight = null;
    });
    return syncInFlight;
  }

  async function joinTripByCode(rawCode: string): Promise<JoinTripResult> {
    const code = normalizeJoinCode(rawCode);
    if (!code) {
      throw new Error('Введите код поездки');
    }

    const services = isFirebaseConfigured() ? await getFirebaseServices() : null;
    if (!services) {
      throw new Error('Облачная синхронизация не настроена');
    }

    if (!checkOnline()) {
      throw new Error('Нет подключения к сети');
    }

    const user = await ensureAuthWithTimeout({
      auth: services.auth,
      timeoutMs,
    });
    if (!user) {
      throw new Error('Не удалось авторизоваться. Проверьте интернет и попробуйте снова');
    }

    const tripId = await lookupTripIdByJoinCode(services.db, code, timeoutMs);
    if (!tripId) {
      throw new Error('Поездка с таким кодом не найдена');
    }

    await addMemberToTrip(services.db, tripId, user.uid, timeoutMs);

    const remoteBundle = await fetchTripBundleFromCloud(services.db, tripId, timeoutMs);
    if (!remoteBundle) {
      throw new Error('Не удалось загрузить данные поездки');
    }

    const remoteWithMember: TripBundle = {
      ...remoteBundle,
      trip: {
        ...remoteBundle.trip,
        memberUids: Array.from(
          new Set([...(remoteBundle.trip.memberUids ?? []), user.uid]),
        ),
      },
    };

    const localBundle = await getTripBundle(tripId, { includeDeleted: true });
    const mergedBundle = localBundle
      ? mergeTripBundles(localBundle, remoteWithMember)
      : remoteWithMember;

    await saveTripBundle(mergedBundle);
    options.onDataChanged?.(tripId);

    return {
      tripId,
      bundle: mergedBundle,
    };
  }

  function registerUnsubscribe(unsub: Unsubscribe): () => void {
    activeSubscriptions.add(unsub);
    return () => {
      activeSubscriptions.delete(unsub);
      unsub();
    };
  }

  function subscribeTrip(
    tripId: string,
    onMerged?: (bundle: TripBundle) => void,
  ): () => void {
    if (!isFirebaseConfigured()) {
      return () => {};
    }

    let unsubscribed = false;
    let innerUnsub: Unsubscribe | null = null;

    void getFirebaseServices().then((services) => {
      if (unsubscribed || !services) {
        return;
      }

      innerUnsub = subscribeToTripBundle(services.db, tripId, async (remoteBundle) => {
        if (unsubscribed) {
          return;
        }
        const localBundle = await getTripBundle(tripId, { includeDeleted: true });
        const merged = localBundle
          ? mergeTripBundles(localBundle, remoteBundle)
          : remoteBundle;
        await saveTripBundle(merged);
        if (!unsubscribed) {
          options.onDataChanged?.(tripId);
          onMerged?.(merged);
        }
      });
    });

    return registerUnsubscribe(() => {
      unsubscribed = true;
      innerUnsub?.();
      innerUnsub = null;
    });
  }

  function subscribeUserTripsList(onMerged?: (trips: Trip[]) => void): () => void {
    if (!isFirebaseConfigured()) {
      return () => {};
    }

    let unsubscribed = false;
    let innerUnsub: Unsubscribe | null = null;

    void getFirebaseServices().then((services) => {
      if (unsubscribed || !services) {
        return;
      }
      const uid = services.auth.currentUser?.uid;
      if (!uid) {
        return;
      }

      innerUnsub = subscribeToUserTrips(services.db, uid, async (remoteTrips) => {
        if (unsubscribed) {
          return;
        }
        const mergedTrips: Trip[] = [];
        for (const remoteTrip of remoteTrips) {
          const localTrip = await getTrip(remoteTrip.id);
          const merged = localTrip ? mergeTrip(localTrip, remoteTrip) : remoteTrip;
          await saveTrip(merged);
          mergedTrips.push(merged);
        }
        if (!unsubscribed) {
          options.onDataChanged?.();
          onMerged?.(mergedTrips);
        }
      });
    });

    return registerUnsubscribe(() => {
      unsubscribed = true;
      innerUnsub?.();
      innerUnsub = null;
    });
  }

  function stopAllSubscriptions(): void {
    for (const unsub of activeSubscriptions) {
      unsub();
    }
    activeSubscriptions.clear();
  }

  return {
    getStatus: () => currentStatus,
    syncNow,
    joinTripByCode,
    subscribeTrip,
    subscribeUserTripsList,
    stopAllSubscriptions,
  };
}
