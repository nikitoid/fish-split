import type { Expense, Participant } from '../types';

/**
 * Returns IDs of active expenses that currently include every active participant.
 * Used to identify "shared" trip expenses when onboarding a new participant.
 */
export function getSharedExpenseIds(
  expenses: Expense[],
  activeParticipants: Participant[],
): string[] {
  const activeIds = activeParticipants.filter((p) => !p.deleted).map((p) => p.id);
  if (activeIds.length === 0) {
    return [];
  }

  const result: string[] = [];
  for (const expense of expenses) {
    if (expense.deleted) {
      continue;
    }
    const participantSet = new Set(expense.participantIds);
    const includesAll = activeIds.every((id) => participantSet.has(id));
    if (includesAll) {
      result.push(expense.id);
    }
  }

  return result;
}

/**
 * Returns IDs of active expenses where `participantId` is the sole active participant
 * and therefore cannot be removed without leaving the expense empty.
 */
export function getLockedExpenseIdsForParticipant(
  expenses: Expense[],
  activeParticipants: Participant[],
  participantId: string,
): Set<string> {
  const activeSet = new Set(
    activeParticipants.filter((p) => !p.deleted).map((p) => p.id),
  );
  const locked = new Set<string>();

  for (const expense of expenses) {
    if (expense.deleted) {
      continue;
    }
    const activeInExpense = new Set(
      expense.participantIds.filter((id) => activeSet.has(id)),
    );
    if (activeInExpense.has(participantId) && activeInExpense.size === 1) {
      locked.add(expense.id);
    }
  }

  return locked;
}

export interface ComputeParticipantExpenseUpdatesParams {
  expenses: Expense[];
  activeParticipants: Participant[];
  participantId: string;
  selectedExpenseIds: string[];
  now: number;
}

/**
 * Computes updated Expense records for toggling a single participant's membership
 * across trip expenses, preserving participant order and the >= 1 participant invariant.
 */
export function computeParticipantExpenseUpdates({
  expenses,
  activeParticipants,
  participantId,
  selectedExpenseIds,
  now,
}: ComputeParticipantExpenseUpdatesParams): Expense[] {
  const orderedActiveIds = activeParticipants
    .filter((p) => !p.deleted)
    .map((p) => p.id);
  const activeSet = new Set(orderedActiveIds);
  if (!activeSet.has(participantId)) {
    return [];
  }

  const selectedSet = new Set(selectedExpenseIds);
  const updated: Expense[] = [];

  for (const expense of expenses) {
    if (expense.deleted) {
      continue;
    }

    const currentlyIncluded = expense.participantIds.includes(participantId);
    const shouldInclude = selectedSet.has(expense.id);

    if (shouldInclude && !currentlyIncluded) {
      const nextSet = new Set([
        ...expense.participantIds.filter((id) => activeSet.has(id)),
        participantId,
      ]);
      const nextParticipantIds = orderedActiveIds.filter((id) => nextSet.has(id));
      updated.push({
        ...expense,
        participantIds: nextParticipantIds,
        updatedAt: now,
      });
    } else if (!shouldInclude && currentlyIncluded) {
      const remainingActive = expense.participantIds.filter(
        (id) => id !== participantId && activeSet.has(id),
      );
      if (remainingActive.length === 0) {
        continue;
      }
      const nextSet = new Set(remainingActive);
      const nextParticipantIds = orderedActiveIds.filter((id) => nextSet.has(id));
      updated.push({
        ...expense,
        participantIds: nextParticipantIds,
        updatedAt: now,
      });
    }
  }

  return updated;
}
