import type {
  AppSettings,
  Expense,
  Participant,
  PaymentRecord,
  Trip,
  TripBundle,
  TripCardSummary,
} from '../types';
import {
  idbGet,
  idbGetAll,
  idbGetAllByIndex,
  idbPut,
  openDB,
  requestToPromise,
  transactionPromise,
  type StoreName,
} from './db';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  roundSettlements: true,
  theme: 'system',
};

const APP_SETTINGS_KEY = 'appSettings';

interface MetaEntry<T> {
  key: string;
  value: T;
}

export interface ReadOptions {
  includeDeleted?: boolean;
}

function filterSoftDeleted<T extends { deleted?: boolean }>(
  items: T[],
  options?: ReadOptions,
): T[] {
  if (options?.includeDeleted) {
    return items;
  }
  return items.filter((item) => !item.deleted);
}

async function softDeleteEntity<T extends { id: string; updatedAt: number; deleted?: boolean }>(
  storeName: StoreName,
  id: string,
  updatedAt: number,
): Promise<void> {
  const existing = await idbGet<T>(storeName, id);
  if (!existing) {
    return;
  }
  await idbPut<T>(storeName, {
    ...existing,
    deleted: true,
    updatedAt,
  });
}

export async function saveTrip(trip: Trip): Promise<void> {
  await idbPut('trips', trip);
}

export async function getTrip(tripId: string): Promise<Trip | null> {
  const trip = await idbGet<Trip>('trips', tripId);
  return trip ?? null;
}

export async function getTrips(options?: ReadOptions): Promise<Trip[]> {
  const all = await idbGetAll<Trip>('trips');
  const filtered = filterSoftDeleted(all, options);

  return filtered.sort((a, b) => {
    if (a.status !== b.status) {
      return a.status === 'active' ? -1 : 1;
    }
    const dateCmp = b.date.localeCompare(a.date);
    if (dateCmp !== 0) {
      return dateCmp;
    }
    if (b.updatedAt !== a.updatedAt) {
      return b.updatedAt - a.updatedAt;
    }
    return a.id.localeCompare(b.id);
  });
}

export async function softDeleteTrip(tripId: string, updatedAt = Date.now()): Promise<void> {
  await softDeleteEntity<Trip>('trips', tripId, updatedAt);
}

export async function saveParticipant(participant: Participant): Promise<void> {
  await idbPut('participants', participant);
}

export async function getParticipant(participantId: string): Promise<Participant | null> {
  const participant = await idbGet<Participant>('participants', participantId);
  return participant ?? null;
}

export async function getParticipantsByTrip(
  tripId: string,
  options?: ReadOptions,
): Promise<Participant[]> {
  const items = await idbGetAllByIndex<Participant>('participants', 'by_tripId', tripId);
  return filterSoftDeleted(items, options).sort((a, b) => {
    if (a.createdAt !== b.createdAt) {
      return a.createdAt - b.createdAt;
    }
    return a.id.localeCompare(b.id);
  });
}

export async function softDeleteParticipant(
  participantId: string,
  updatedAt = Date.now(),
): Promise<void> {
  await softDeleteEntity<Participant>('participants', participantId, updatedAt);
}

export async function saveExpense(expense: Expense): Promise<void> {
  await idbPut('expenses', expense);
}

/** Persists multiple expense records in a single IndexedDB readwrite transaction. */
export async function saveExpenses(expenses: Expense[]): Promise<void> {
  if (expenses.length === 0) {
    return;
  }
  const db = await openDB();
  const tx = db.transaction('expenses', 'readwrite');
  const store = tx.objectStore('expenses');
  for (const expense of expenses) {
    store.put(expense);
  }
  await transactionPromise(tx);
}

export async function getExpense(expenseId: string): Promise<Expense | null> {
  const expense = await idbGet<Expense>('expenses', expenseId);
  return expense ?? null;
}

export async function getExpensesByTrip(
  tripId: string,
  options?: ReadOptions,
): Promise<Expense[]> {
  const items = await idbGetAllByIndex<Expense>('expenses', 'by_tripId', tripId);
  return filterSoftDeleted(items, options).sort((a, b) => {
    if (b.createdAt !== a.createdAt) {
      return b.createdAt - a.createdAt;
    }
    return a.id.localeCompare(b.id);
  });
}

export async function softDeleteExpense(
  expenseId: string,
  updatedAt = Date.now(),
): Promise<void> {
  await softDeleteEntity<Expense>('expenses', expenseId, updatedAt);
}

export async function savePayment(payment: PaymentRecord): Promise<void> {
  await idbPut('payments', payment);
}

export async function getPayment(paymentId: string): Promise<PaymentRecord | null> {
  const payment = await idbGet<PaymentRecord>('payments', paymentId);
  return payment ?? null;
}

export async function getPaymentsByTrip(tripId: string): Promise<PaymentRecord[]> {
  const items = await idbGetAllByIndex<PaymentRecord>('payments', 'by_tripId', tripId);
  return items.sort((a, b) => a.id.localeCompare(b.id));
}

export async function getTripBundle(
  tripId: string,
  options?: ReadOptions,
): Promise<TripBundle | null> {
  const trip = await getTrip(tripId);
  if (!trip || (trip.deleted && !options?.includeDeleted)) {
    return null;
  }

  const [participants, expenses, payments] = await Promise.all([
    getParticipantsByTrip(tripId, options),
    getExpensesByTrip(tripId, options),
    getPaymentsByTrip(tripId),
  ]);

  return {
    trip,
    participants,
    expenses,
    payments,
  };
}

export async function saveTripBundle(bundle: TripBundle): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(['trips', 'participants', 'expenses', 'payments'], 'readwrite');

  tx.objectStore('trips').put(bundle.trip);

  const participantsStore = tx.objectStore('participants');
  for (const participant of bundle.participants) {
    participantsStore.put(participant);
  }

  const expensesStore = tx.objectStore('expenses');
  for (const expense of bundle.expenses) {
    expensesStore.put(expense);
  }

  const paymentsStore = tx.objectStore('payments');
  for (const payment of bundle.payments) {
    paymentsStore.put(payment);
  }

  await transactionPromise(tx);
}

/** Aggregates participant counts, names, and total expenses for all given trips in one IDB transaction. */
export async function getAllTripSummaries(
  trips: Trip[],
): Promise<Record<string, TripCardSummary>> {
  const summaries: Record<string, TripCardSummary> = {};
  if (trips.length === 0) {
    return summaries;
  }

  const tripIds = new Set<string>();
  for (const trip of trips) {
    tripIds.add(trip.id);
    summaries[trip.id] = {
      totalCents: 0,
      participantCount: 0,
      participantNames: [],
    };
  }

  const db = await openDB();
  const tx = db.transaction(['participants', 'expenses'], 'readonly');

  const [allParticipants, allExpenses] = await Promise.all([
    requestToPromise(tx.objectStore('participants').getAll() as IDBRequest<Participant[]>),
    requestToPromise(tx.objectStore('expenses').getAll() as IDBRequest<Expense[]>),
  ]);

  for (const participant of allParticipants) {
    if (participant.deleted || !tripIds.has(participant.tripId)) {
      continue;
    }
    const summary = summaries[participant.tripId];
    summary.participantCount += 1;
    summary.participantNames.push(participant.name);
  }

  for (const expense of allExpenses) {
    if (expense.deleted || !tripIds.has(expense.tripId)) {
      continue;
    }
    summaries[expense.tripId].totalCents += expense.amountCents;
  }

  return summaries;
}

export async function getAppSettings(): Promise<AppSettings> {
  const record = await idbGet<MetaEntry<Partial<AppSettings>>>('meta', APP_SETTINGS_KEY);
  if (!record?.value) {
    return { ...DEFAULT_APP_SETTINGS };
  }
  return {
    roundSettlements: record.value.roundSettlements ?? DEFAULT_APP_SETTINGS.roundSettlements,
    theme: record.value.theme ?? DEFAULT_APP_SETTINGS.theme,
  };
}

export async function saveAppSettings(settings: AppSettings): Promise<void> {
  await idbPut<MetaEntry<AppSettings>>('meta', {
    key: APP_SETTINGS_KEY,
    value: settings,
  });
}
