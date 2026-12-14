import type { Firestore, Unsubscribe } from 'firebase/firestore';
import type {
  Expense,
  OutboxOperation,
  Participant,
  PaymentRecord,
  Trip,
  TripBundle,
} from '../types';
import { withTimeout } from './authService';

export const DEFAULT_SYNC_TIMEOUT_MS = 10000;

/** Normalizes a 6-character trip join code (trim + uppercase). */
export function normalizeJoinCode(code: string): string {
  return code.trim().toUpperCase();
}

function stripUndefined<T extends Record<string, unknown>>(data: T): T {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined) {
      result[key] = value;
    }
  }
  return result as T;
}

function normalizeTripPayload(
  raw: Record<string, unknown>,
  uid: string,
  isDelete: boolean,
): Record<string, unknown> {
  const existingMembers = Array.isArray(raw.memberUids)
    ? (raw.memberUids as string[])
    : [];
  const memberUids = Array.from(new Set([...existingMembers, uid]));
  const ownerUid = typeof raw.ownerUid === 'string' && raw.ownerUid ? raw.ownerUid : uid;

  return stripUndefined({
    ...raw,
    ownerUid,
    memberUids,
    ...(isDelete ? { deleted: true } : {}),
  });
}

function isIgnorableDeleteError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const code = (error as { code?: unknown }).code;
  return code === 'not-found' || code === 'permission-denied';
}

const DELETE_BATCH_LIMIT = 450;

/**
 * Deletes a trip (and its subcollections + joinCode) from Firestore for the owner,
 * or removes the current user from `memberUids` if they are a joined participant.
 */
export async function deleteTripFromCloud(
  db: Firestore,
  tripId: string,
  uid: string,
  fallbackJoinCode?: string,
  timeoutMs = DEFAULT_SYNC_TIMEOUT_MS,
): Promise<void> {
  const {
    arrayRemove,
    collection,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    updateDoc,
    writeBatch,
  } = await import('firebase/firestore');

  const tryDeleteJoinCode = async (rawCode?: string) => {
    const normalizedCode = typeof rawCode === 'string' ? normalizeJoinCode(rawCode) : '';
    if (!normalizedCode) {
      return;
    }
    try {
      await withTimeout(
        deleteDoc(doc(db, 'joinCodes', normalizedCode)),
        timeoutMs,
        'deleteJoinCode',
      );
    } catch (error) {
      if (!isIgnorableDeleteError(error)) {
        throw error;
      }
    }
  };

  const tripRef = doc(db, 'trips', tripId);
  let tripSnap;
  try {
    tripSnap = await withTimeout(getDoc(tripRef), timeoutMs, 'fetchTripForDelete');
  } catch (error) {
    if (isIgnorableDeleteError(error)) {
      await tryDeleteJoinCode(fallbackJoinCode);
      return;
    }
    throw error;
  }

  if (!tripSnap.exists()) {
    await tryDeleteJoinCode(fallbackJoinCode);
    return;
  }

  const tripData = tripSnap.data() as { ownerUid?: unknown; joinCode?: unknown };
  const remoteOwnerUid = tripData.ownerUid;

  if (typeof remoteOwnerUid === 'string' && remoteOwnerUid && remoteOwnerUid !== uid) {
    await withTimeout(
      updateDoc(tripRef, {
        memberUids: arrayRemove(uid),
        updatedAt: Date.now(),
      }),
      timeoutMs,
      'leaveTripOnDelete',
    );
    return;
  }

  const [participantsSnap, expensesSnap, paymentsSnap] = await withTimeout(
    Promise.all([
      getDocs(collection(db, 'trips', tripId, 'participants')),
      getDocs(collection(db, 'trips', tripId, 'expenses')),
      getDocs(collection(db, 'trips', tripId, 'payments')),
    ]),
    timeoutMs,
    'fetchTripSubcollectionsForDelete',
  );

  const subcollectionRefs = [
    ...participantsSnap.docs.map((d) => d.ref),
    ...expensesSnap.docs.map((d) => d.ref),
    ...paymentsSnap.docs.map((d) => d.ref),
  ];

  // Delete subcollections before the parent trip document so Firestore rules' isTripMember(tripId) still succeeds.
  for (let i = 0; i < subcollectionRefs.length; i += DELETE_BATCH_LIMIT) {
    const chunk = subcollectionRefs.slice(i, i + DELETE_BATCH_LIMIT);
    const batch = writeBatch(db);
    for (const ref of chunk) {
      batch.delete(ref);
    }
    await withTimeout(batch.commit(), timeoutMs, 'deleteTripSubcollections');
  }

  const effectiveJoinCode =
    typeof tripData.joinCode === 'string' && tripData.joinCode
      ? tripData.joinCode
      : fallbackJoinCode;
  await tryDeleteJoinCode(effectiveJoinCode);

  try {
    await withTimeout(deleteDoc(tripRef), timeoutMs, 'deleteTrip');
  } catch (error) {
    if ((error as { code?: unknown } | null)?.code !== 'not-found') {
      throw error;
    }
  }
}

/** Writes a single Outbox operation atomically to Firestore with timeout protection. */
export async function pushOutboxOperation(
  db: Firestore,
  operation: OutboxOperation,
  uid: string,
  timeoutMs = DEFAULT_SYNC_TIMEOUT_MS,
): Promise<void> {
  const rawPayload: Record<string, unknown> =
    operation.payload && typeof operation.payload === 'object'
      ? { ...(operation.payload as Record<string, unknown>) }
      : { id: operation.entityId, tripId: operation.tripId };
  const isDelete = operation.action === 'delete';

  if (operation.entityType === 'trip' && isDelete) {
    const fallbackJoinCode =
      typeof rawPayload.joinCode === 'string' ? rawPayload.joinCode : undefined;
    await deleteTripFromCloud(db, operation.entityId, uid, fallbackJoinCode, timeoutMs);
    return;
  }

  const { doc, setDoc } = await import('firebase/firestore');

  if (operation.entityType === 'trip') {
    const tripPayload = normalizeTripPayload(rawPayload, uid, isDelete);
    const tripRef = doc(db, 'trips', operation.entityId);
    await withTimeout(
      setDoc(tripRef, tripPayload, { merge: true }),
      timeoutMs,
      'pushTrip',
    );

    const joinCode =
      typeof tripPayload.joinCode === 'string'
        ? normalizeJoinCode(tripPayload.joinCode)
        : '';
    if (joinCode && !tripPayload.deleted) {
      const codeRef = doc(db, 'joinCodes', joinCode);
      await withTimeout(
        setDoc(
          codeRef,
          stripUndefined({
            tripId: operation.entityId,
            ownerUid: tripPayload.ownerUid,
            updatedAt:
              typeof tripPayload.updatedAt === 'number'
                ? tripPayload.updatedAt
                : Date.now(),
          }),
          { merge: true },
        ),
        timeoutMs,
        'pushJoinCode',
      );
    }
    return;
  }

  const subcollectionMap: Record<Exclude<OutboxOperation['entityType'], 'trip'>, string> = {
    participant: 'participants',
    expense: 'expenses',
    payment: 'payments',
  };

  const subcollection = subcollectionMap[operation.entityType];
  const entityRef = doc(db, 'trips', operation.tripId, subcollection, operation.entityId);
  const entityPayload = stripUndefined({
    ...rawPayload,
    tripId: operation.tripId,
    ...(isDelete ? { deleted: true } : {}),
  });

  await withTimeout(
    setDoc(entityRef, entityPayload, { merge: true }),
    timeoutMs,
    `push_${operation.entityType}`,
  );
}

/** Resolves a tripId from the `joinCodes/{code}` index document. */
export async function lookupTripIdByJoinCode(
  db: Firestore,
  code: string,
  timeoutMs = DEFAULT_SYNC_TIMEOUT_MS,
): Promise<string | null> {
  const normalized = normalizeJoinCode(code);
  if (!normalized) {
    return null;
  }

  const { doc, getDoc } = await import('firebase/firestore');
  const codeRef = doc(db, 'joinCodes', normalized);
  const snap = await withTimeout(getDoc(codeRef), timeoutMs, 'lookupJoinCode');
  if (!snap.exists()) {
    return null;
  }

  const data = snap.data() as { tripId?: unknown } | undefined;
  return typeof data?.tripId === 'string' && data.tripId ? data.tripId : null;
}

/** Adds the user's uid to `trips/{tripId}.memberUids`. */
export async function addMemberToTrip(
  db: Firestore,
  tripId: string,
  uid: string,
  timeoutMs = DEFAULT_SYNC_TIMEOUT_MS,
): Promise<void> {
  const { arrayUnion, doc, updateDoc } = await import('firebase/firestore');
  const tripRef = doc(db, 'trips', tripId);
  await withTimeout(
    updateDoc(tripRef, {
      memberUids: arrayUnion(uid),
      updatedAt: Date.now(),
    }),
    timeoutMs,
    'addMemberToTrip',
  );
}

/** Downloads a complete TripBundle (trip + participants + expenses + payments) from Firestore. */
export async function fetchTripBundleFromCloud(
  db: Firestore,
  tripId: string,
  timeoutMs = DEFAULT_SYNC_TIMEOUT_MS,
): Promise<TripBundle | null> {
  const { collection, doc, getDoc, getDocs } = await import('firebase/firestore');
  const tripSnap = await withTimeout(
    getDoc(doc(db, 'trips', tripId)),
    timeoutMs,
    'fetchTrip',
  );
  if (!tripSnap.exists()) {
    return null;
  }

  const tripData = tripSnap.data() as Trip;
  const trip: Trip = {
    ...tripData,
    id: tripData.id || tripSnap.id,
  };

  const [participantsSnap, expensesSnap, paymentsSnap] = await withTimeout(
    Promise.all([
      getDocs(collection(db, 'trips', tripId, 'participants')),
      getDocs(collection(db, 'trips', tripId, 'expenses')),
      getDocs(collection(db, 'trips', tripId, 'payments')),
    ]),
    timeoutMs,
    'fetchTripSubcollections',
  );

  const participants = participantsSnap.docs.map((d) => {
    const data = d.data() as Participant;
    return { ...data, id: data.id || d.id };
  });
  const expenses = expensesSnap.docs.map((d) => {
    const data = d.data() as Expense;
    return { ...data, id: data.id || d.id };
  });
  const payments = paymentsSnap.docs.map((d) => {
    const data = d.data() as PaymentRecord;
    return { ...data, id: data.id || d.id };
  });

  return {
    trip,
    participants,
    expenses,
    payments,
  };
}

/** Subscribes in real time to all trips where `uid` is in `memberUids`. */
export function subscribeToUserTrips(
  db: Firestore,
  uid: string,
  onTrips: (trips: Trip[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  let unsubscribed = false;
  let innerUnsub: Unsubscribe | null = null;

  void import('firebase/firestore')
    .then(({ collection, onSnapshot, query, where }) => {
      if (unsubscribed) {
        return;
      }
      const tripsQuery = query(
        collection(db, 'trips'),
        where('memberUids', 'array-contains', uid),
      );

      innerUnsub = onSnapshot(
        tripsQuery,
        (snapshot) => {
          if (unsubscribed) {
            return;
          }
          const trips = snapshot.docs.map((d) => {
            const data = d.data() as Trip;
            return { ...data, id: data.id || d.id };
          });
          onTrips(trips);
        },
        (error) => {
          if (!unsubscribed) {
            onError?.(error);
          }
        },
      );
    })
    .catch((error: unknown) => {
      if (!unsubscribed) {
        onError?.(error instanceof Error ? error : new Error('Ошибка подписки на поездки'));
      }
    });

  return () => {
    unsubscribed = true;
    innerUnsub?.();
    innerUnsub = null;
  };
}

/** Subscribes in real time to a single trip document and its subcollections. */
export function subscribeToTripBundle(
  db: Firestore,
  tripId: string,
  onBundle: (bundle: TripBundle) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  let unsubscribed = false;
  let unsubs: Unsubscribe[] = [];

  void import('firebase/firestore')
    .then(({ collection, doc, onSnapshot }) => {
      if (unsubscribed) {
        return;
      }

      let latestTrip: Trip | null = null;
      let latestParticipants: Participant[] = [];
      let latestExpenses: Expense[] = [];
      let latestPayments: PaymentRecord[] = [];
      let hasTripSnapshot = false;

      const emitIfReady = () => {
        if (unsubscribed || !hasTripSnapshot || !latestTrip) {
          return;
        }
        onBundle({
          trip: latestTrip,
          participants: latestParticipants,
          expenses: latestExpenses,
          payments: latestPayments,
        });
      };

      const unsubTrip = onSnapshot(
        doc(db, 'trips', tripId),
        (snap) => {
          hasTripSnapshot = true;
          if (!snap.exists()) {
            latestTrip = null;
            return;
          }
          const data = snap.data() as Trip;
          latestTrip = { ...data, id: data.id || snap.id };
          emitIfReady();
        },
        (error) => {
          if (!unsubscribed) {
            onError?.(error);
          }
        },
      );

      const unsubParticipants = onSnapshot(
        collection(db, 'trips', tripId, 'participants'),
        (snap) => {
          latestParticipants = snap.docs.map((d) => {
            const data = d.data() as Participant;
            return { ...data, id: data.id || d.id };
          });
          emitIfReady();
        },
        (error) => {
          if (!unsubscribed) {
            onError?.(error);
          }
        },
      );

      const unsubExpenses = onSnapshot(
        collection(db, 'trips', tripId, 'expenses'),
        (snap) => {
          latestExpenses = snap.docs.map((d) => {
            const data = d.data() as Expense;
            return { ...data, id: data.id || d.id };
          });
          emitIfReady();
        },
        (error) => {
          if (!unsubscribed) {
            onError?.(error);
          }
        },
      );

      const unsubPayments = onSnapshot(
        collection(db, 'trips', tripId, 'payments'),
        (snap) => {
          latestPayments = snap.docs.map((d) => {
            const data = d.data() as PaymentRecord;
            return { ...data, id: data.id || d.id };
          });
          emitIfReady();
        },
        (error) => {
          if (!unsubscribed) {
            onError?.(error);
          }
        },
      );

      unsubs = [unsubTrip, unsubParticipants, unsubExpenses, unsubPayments];
    })
    .catch((error: unknown) => {
      if (!unsubscribed) {
        onError?.(error instanceof Error ? error : new Error('Ошибка подписки на поездку'));
      }
    });

  return () => {
    unsubscribed = true;
    for (const unsub of unsubs) {
      unsub();
    }
    unsubs = [];
  };
}
