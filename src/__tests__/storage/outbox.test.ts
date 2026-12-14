import { beforeEach, describe, expect, it } from 'vitest';
import { resetDB } from '../../storage/db';
import {
  enqueueOutbox,
  getOutboxCount,
  getPendingOutbox,
  markOutboxRetry,
  removeOutboxByTripId,
  removeOutboxItems,
} from '../../storage/outbox';

describe('outbox', () => {
  beforeEach(async () => {
    await resetDB();
  });

  it('enqueues operations, reads in FIFO order, increments retryCount, and removes completed items', async () => {
    const op1 = await enqueueOutbox({
      id: 'op-1',
      tripId: 'trip-1',
      entityType: 'trip',
      entityId: 'trip-1',
      action: 'upsert',
      payload: { title: 'Волга' },
      createdAt: 100,
    });
    const op2 = await enqueueOutbox({
      id: 'op-2',
      tripId: 'trip-1',
      entityType: 'expense',
      entityId: 'exp-1',
      action: 'upsert',
      payload: { amountCents: 5000 },
      createdAt: 200,
    });

    expect(op1.retryCount).toBe(0);
    expect(op2.retryCount).toBe(0);
    expect(await getOutboxCount()).toBe(2);

    const pending = await getPendingOutbox();
    expect(pending.map((item) => item.id)).toEqual(['op-1', 'op-2']);

    const retried = await markOutboxRetry('op-1');
    expect(retried?.retryCount).toBe(1);

    const retriedTwice = await markOutboxRetry('op-1');
    expect(retriedTwice?.retryCount).toBe(2);
    expect(await markOutboxRetry('missing')).toBeUndefined();

    await removeOutboxItems(['op-1']);
    expect(await getOutboxCount()).toBe(1);
    expect((await getPendingOutbox()).map((i) => i.id)).toEqual(['op-2']);
  });

  it('coalesces repeated upsert/delete operations for the same entity while keeping FIFO position', async () => {
    const first = await enqueueOutbox({
      id: 'op-first',
      tripId: 'trip-1',
      entityType: 'expense',
      entityId: 'exp-1',
      action: 'upsert',
      payload: { amountCents: 1000, comment: 'v1' },
      createdAt: 100,
    });
    await enqueueOutbox({
      id: 'op-other',
      tripId: 'trip-1',
      entityType: 'expense',
      entityId: 'exp-2',
      action: 'upsert',
      payload: { amountCents: 2000 },
      createdAt: 150,
    });

    await markOutboxRetry(first.id);

    // Repeated upsert on exp-1 should coalesce into op-first with latest payload, createdAt=100, retryCount=0
    const updated = await enqueueOutbox({
      tripId: 'trip-1',
      entityType: 'expense',
      entityId: 'exp-1',
      action: 'upsert',
      payload: { amountCents: 1500, comment: 'v2' },
      createdAt: 300,
    });

    expect(updated.id).toBe('op-first');
    expect(updated.createdAt).toBe(100);
    expect(updated.retryCount).toBe(0);
    expect(updated.payload).toEqual({ amountCents: 1500, comment: 'v2' });
    expect(await getOutboxCount()).toBe(2);

    // upsert + delete collapses into delete
    const deleted = await enqueueOutbox({
      tripId: 'trip-1',
      entityType: 'expense',
      entityId: 'exp-1',
      action: 'delete',
      payload: { id: 'exp-1', deleted: true },
      createdAt: 400,
    });
    expect(deleted.id).toBe('op-first');
    expect(deleted.action).toBe('delete');
    expect(deleted.createdAt).toBe(100);
    expect(await getOutboxCount()).toBe(2);

    // delete + upsert collapses into upsert
    const restored = await enqueueOutbox({
      tripId: 'trip-1',
      entityType: 'expense',
      entityId: 'exp-1',
      action: 'upsert',
      payload: { amountCents: 1700, deleted: false },
      createdAt: 500,
    });
    expect(restored.id).toBe('op-first');
    expect(restored.action).toBe('upsert');
    expect(restored.payload).toEqual({ amountCents: 1700, deleted: false });

    const queue = await getPendingOutbox();
    expect(queue.map((i) => i.entityId)).toEqual(['exp-1', 'exp-2']);
  });

  it('does not coalesce operations with different entityType or tripId', async () => {
    await enqueueOutbox({
      tripId: 'trip-1',
      entityType: 'participant',
      entityId: 'shared-id',
      action: 'upsert',
      payload: { name: 'A' },
      createdAt: 100,
    });
    await enqueueOutbox({
      tripId: 'trip-1',
      entityType: 'expense',
      entityId: 'shared-id',
      action: 'upsert',
      payload: { amountCents: 100 },
      createdAt: 200,
    });
    await enqueueOutbox({
      tripId: 'trip-2',
      entityType: 'expense',
      entityId: 'shared-id',
      action: 'upsert',
      payload: { amountCents: 200 },
      createdAt: 300,
    });

    expect(await getOutboxCount()).toBe(3);
  });

  it('removes all outbox operations for a deleted trip without touching other trips', async () => {
    await enqueueOutbox({
      tripId: 'trip-1',
      entityType: 'trip',
      entityId: 'trip-1',
      action: 'upsert',
      payload: { title: 'Волга' },
      createdAt: 100,
    });
    await enqueueOutbox({
      tripId: 'trip-1',
      entityType: 'participant',
      entityId: 'p-1',
      action: 'upsert',
      payload: { name: 'Иван' },
      createdAt: 110,
    });
    await enqueueOutbox({
      tripId: 'trip-2',
      entityType: 'trip',
      entityId: 'trip-2',
      action: 'upsert',
      payload: { title: 'Ока' },
      createdAt: 120,
    });

    await removeOutboxByTripId('trip-1');

    const remaining = await getPendingOutbox();
    expect(remaining).toHaveLength(1);
    expect(remaining[0].tripId).toBe('trip-2');
  });
});
