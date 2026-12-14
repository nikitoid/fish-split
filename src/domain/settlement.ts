import type {
  CategoryTotal,
  Expense,
  ExpenseCategoryId,
  Participant,
  ParticipantSummary,
  PaymentRecord,
  Transfer,
  TransferWithStatus,
} from '../types';

export type {
  CategoryTotal,
  ParticipantSummary,
  Transfer,
  TransferWithStatus,
} from '../types';

export function makePaymentId(fromId: string, toId: string): string {
  return `${fromId}__${toId}`;
}

export function splitAmountEvenly(
  amountCents: number,
  participantIds: string[],
): Record<string, number> {
  const uniqueSortedIds = Array.from(new Set(participantIds)).sort((a, b) =>
    a.localeCompare(b),
  );
  const count = uniqueSortedIds.length;
  if (count === 0) {
    return {};
  }

  const baseShare = Math.floor(amountCents / count);
  const remainder = amountCents - baseShare * count;
  const result: Record<string, number> = {};

  for (let i = 0; i < count; i += 1) {
    result[uniqueSortedIds[i]] = baseShare + (i < remainder ? 1 : 0);
  }

  return result;
}

export function calculateParticipantSummaries(
  participants: Participant[],
  expenses: Expense[],
): ParticipantSummary[] {
  const activeParticipants = participants.filter((p) => !p.deleted);
  const activeIds = new Set(activeParticipants.map((p) => p.id));

  const paidById = new Map<string, number>();
  const shareById = new Map<string, number>();

  for (const participant of activeParticipants) {
    paidById.set(participant.id, 0);
    shareById.set(participant.id, 0);
  }

  for (const expense of expenses) {
    if (expense.deleted) {
      continue;
    }
    if (!activeIds.has(expense.payerId)) {
      continue;
    }

    const validRecipients = expense.participantIds.filter((id) => activeIds.has(id));
    if (validRecipients.length === 0) {
      continue;
    }

    paidById.set(
      expense.payerId,
      (paidById.get(expense.payerId) ?? 0) + expense.amountCents,
    );

    const shares = splitAmountEvenly(expense.amountCents, validRecipients);
    for (const [participantId, share] of Object.entries(shares)) {
      shareById.set(participantId, (shareById.get(participantId) ?? 0) + share);
    }
  }

  return activeParticipants.map((participant) => {
    const paidCents = paidById.get(participant.id) ?? 0;
    const shareCents = shareById.get(participant.id) ?? 0;
    return {
      participantId: participant.id,
      name: participant.name,
      paidCents,
      shareCents,
      balanceCents: paidCents - shareCents,
    };
  });
}

interface BalanceEntry {
  id: string;
  amount: number;
}

export function calculateOptimalTransfers(
  summaries: ParticipantSummary[],
  options?: { roundToWhole?: boolean },
): Transfer[] {
  const creditors: BalanceEntry[] = [];
  const debtors: BalanceEntry[] = [];

  for (const summary of summaries) {
    if (summary.balanceCents > 0) {
      creditors.push({ id: summary.participantId, amount: summary.balanceCents });
    } else if (summary.balanceCents < 0) {
      debtors.push({ id: summary.participantId, amount: -summary.balanceCents });
    }
  }

  const byAmountDescThenId = (a: BalanceEntry, b: BalanceEntry): number => {
    if (b.amount !== a.amount) {
      return b.amount - a.amount;
    }
    return a.id.localeCompare(b.id);
  };

  const rawTransfers: Transfer[] = [];

  while (creditors.length > 0 && debtors.length > 0) {
    creditors.sort(byAmountDescThenId);
    debtors.sort(byAmountDescThenId);

    const topCreditor = creditors[0];
    const topDebtor = debtors[0];
    const transferAmount = Math.min(topCreditor.amount, topDebtor.amount);

    if (transferAmount <= 0) {
      break;
    }

    rawTransfers.push({
      fromId: topDebtor.id,
      toId: topCreditor.id,
      amountCents: transferAmount,
    });

    topCreditor.amount -= transferAmount;
    topDebtor.amount -= transferAmount;

    if (topCreditor.amount === 0) {
      creditors.shift();
    }
    if (topDebtor.amount === 0) {
      debtors.shift();
    }
  }

  if (!options?.roundToWhole) {
    return rawTransfers;
  }

  return rawTransfers
    .map((transfer) => ({
      ...transfer,
      amountCents: Math.floor((transfer.amountCents + 50) / 100) * 100,
    }))
    .filter((transfer) => transfer.amountCents > 0);
}

export function mergeTransfersWithPayments(
  transfers: Transfer[],
  payments: PaymentRecord[],
  tripId: string,
): TransferWithStatus[] {
  const tripPayments = payments.filter((p) => p.tripId === tripId);

  return transfers.map((transfer) => {
    const paymentId = makePaymentId(transfer.fromId, transfer.toId);
    const match = tripPayments.find(
      (p) =>
        p.id === paymentId ||
        (p.fromId === transfer.fromId && p.toId === transfer.toId),
    );

    const paid = Boolean(
      match && match.paid && match.amountCents === transfer.amountCents,
    );

    return {
      ...transfer,
      paymentId,
      tripId,
      paid,
    };
  });
}

export function calculateCategoryTotals(expenses: Expense[]): CategoryTotal[] {
  const activeExpenses = expenses.filter((e) => !e.deleted);
  const totalsByCategory = new Map<ExpenseCategoryId, { amountCents: number; count: number }>();

  let grandTotalCents = 0;
  for (const expense of activeExpenses) {
    grandTotalCents += expense.amountCents;
    const prev = totalsByCategory.get(expense.category) ?? { amountCents: 0, count: 0 };
    totalsByCategory.set(expense.category, {
      amountCents: prev.amountCents + expense.amountCents,
      count: prev.count + 1,
    });
  }

  const results: CategoryTotal[] = [];
  for (const [category, data] of totalsByCategory.entries()) {
    const percentage =
      grandTotalCents > 0
        ? Math.round((data.amountCents / grandTotalCents) * 1000) / 10
        : 0;
    results.push({
      category,
      amountCents: data.amountCents,
      count: data.count,
      percentage,
    });
  }

  return results.sort((a, b) => {
    if (b.amountCents !== a.amountCents) {
      return b.amountCents - a.amountCents;
    }
    return a.category.localeCompare(b.category);
  });
}
