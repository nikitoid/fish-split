import type { Trip, TripBundle } from '../types';

export interface MergeableEntity {
  id: string;
  updatedAt: number;
  deleted?: boolean;
}

function pickWinner<T extends MergeableEntity>(local: T, remote: T): T {
  if (remote.updatedAt > local.updatedAt) {
    return remote;
  }
  if (local.updatedAt > remote.updatedAt) {
    return local;
  }
  if (local.deleted && !remote.deleted) {
    return local;
  }
  if (remote.deleted && !local.deleted) {
    return remote;
  }
  return remote;
}

export function mergeEntityLists<T extends MergeableEntity>(local: T[], remote: T[]): T[] {
  const merged = new Map<string, T>();

  for (const item of local) {
    merged.set(item.id, item);
  }

  for (const item of remote) {
    const existing = merged.get(item.id);
    merged.set(item.id, existing ? pickWinner(existing, item) : item);
  }

  return Array.from(merged.values());
}

export function mergeTrip(local: Trip, remote: Trip): Trip {
  const winner = pickWinner(local, remote);

  if (!local.memberUids && !remote.memberUids) {
    return winner;
  }

  const memberUids = Array.from(
    new Set([...(local.memberUids ?? []), ...(remote.memberUids ?? [])]),
  );

  return {
    ...winner,
    memberUids,
  };
}

export function mergeTripBundles(local: TripBundle, remote: TripBundle): TripBundle {
  return {
    trip: mergeTrip(local.trip, remote.trip),
    participants: mergeEntityLists(local.participants, remote.participants),
    expenses: mergeEntityLists(local.expenses, remote.expenses),
    payments: mergeEntityLists(local.payments, remote.payments),
  };
}
