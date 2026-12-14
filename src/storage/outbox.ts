import type { OutboxEntityType, OutboxOperation } from '../types';
import {
  idbCount,
  idbDeleteMany,
  idbGet,
  idbGetAll,
  idbPut,
  openDB,
  requestToPromise,
  transactionPromise,
} from './db';

export interface EnqueueOutboxInput {
  id?: string;
  tripId: string;
  entityType: OutboxEntityType;
  entityId: string;
  action: 'upsert' | 'delete';
  payload: unknown;
  createdAt?: number;
}

function generateOutboxId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `outbox-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function sortOutboxFIFO(items: OutboxOperation[]): OutboxOperation[] {
  return items.sort((a, b) => {
    if (a.createdAt !== b.createdAt) {
      return a.createdAt - b.createdAt;
    }
    return a.id.localeCompare(b.id);
  });
}

export async function enqueueOutbox(input: EnqueueOutboxInput): Promise<OutboxOperation> {
  const db = await openDB();
  const tx = db.transaction('outbox', 'readwrite');
  const store = tx.objectStore('outbox');

  const allItems = await requestToPromise(store.getAll() as IDBRequest<OutboxOperation[]>);
  const matching = sortOutboxFIFO(
    allItems.filter(
      (item) =>
        item.tripId === input.tripId &&
        item.entityType === input.entityType &&
        item.entityId === input.entityId,
    ),
  );

  const operation: OutboxOperation = matching.length > 0
    ? {
        id: matching[0].id,
        tripId: input.tripId,
        entityType: input.entityType,
        entityId: input.entityId,
        action: input.action,
        payload: input.payload,
        createdAt: matching[0].createdAt,
        retryCount: 0,
      }
    : {
        id: input.id ?? generateOutboxId(),
        tripId: input.tripId,
        entityType: input.entityType,
        entityId: input.entityId,
        action: input.action,
        payload: input.payload,
        createdAt: input.createdAt ?? Date.now(),
        retryCount: 0,
      };

  store.put(operation);

  for (let i = 1; i < matching.length; i++) {
    store.delete(matching[i].id);
  }

  await transactionPromise(tx);
  return operation;
}

export async function getPendingOutbox(): Promise<OutboxOperation[]> {
  const items = await idbGetAll<OutboxOperation>('outbox');
  return sortOutboxFIFO(items);
}

export async function removeOutboxItems(ids: string[]): Promise<void> {
  await idbDeleteMany('outbox', ids);
}

export async function removeOutboxByTripId(tripId: string): Promise<void> {
  const db = await openDB();
  const tx = db.transaction('outbox', 'readwrite');
  const store = tx.objectStore('outbox');
  const allItems = await requestToPromise(store.getAll() as IDBRequest<OutboxOperation[]>);

  for (const item of allItems) {
    if (item.tripId === tripId) {
      store.delete(item.id);
    }
  }

  await transactionPromise(tx);
}

export async function markOutboxRetry(id: string): Promise<OutboxOperation | undefined> {
  const existing = await idbGet<OutboxOperation>('outbox', id);
  if (!existing) {
    return undefined;
  }

  const updated: OutboxOperation = {
    ...existing,
    retryCount: existing.retryCount + 1,
  };
  await idbPut('outbox', updated);
  return updated;
}

export async function getOutboxCount(): Promise<number> {
  return idbCount('outbox');
}
