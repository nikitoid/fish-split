import type { TripBundle } from '../types';
import { getCategoryMeta } from './categories';
import { formatCents } from './currency';
import {
  calculateCategoryTotals,
  calculateOptimalTransfers,
  calculateParticipantSummaries,
  mergeTransfersWithPayments,
} from './settlement';

export function buildTripSummaryText(
  bundle: TripBundle,
  options: { roundToWhole: boolean },
): string {
  const { trip, participants, expenses, payments } = bundle;
  const formatOptions = { roundToWhole: options.roundToWhole };

  const activeExpenses = expenses.filter((e) => !e.deleted);
  const totalSpentCents = activeExpenses.reduce((sum, e) => sum + e.amountCents, 0);

  const nameById = new Map(
    participants.filter((p) => !p.deleted).map((p) => [p.id, p.name]),
  );

  const summaries = calculateParticipantSummaries(participants, expenses);
  const transfers = calculateOptimalTransfers(summaries, formatOptions);
  const transfersWithStatus = mergeTransfersWithPayments(
    transfers,
    payments,
    trip.id,
  );
  const categoryTotals = calculateCategoryTotals(expenses);

  const lines: string[] = [
    `🎣 Fish&Split — ${trip.title}`,
    `Дата: ${trip.date}`,
    `Всего потрачено: ${formatCents(totalSpentCents, trip.currency, formatOptions)}`,
    '',
    '💸 Переводы:',
  ];

  if (transfersWithStatus.length === 0) {
    lines.push('Все в расчёте!');
  } else {
    for (const transfer of transfersWithStatus) {
      const fromName = nameById.get(transfer.fromId) ?? 'Участник';
      const toName = nameById.get(transfer.toId) ?? 'Участник';
      const amountText = formatCents(transfer.amountCents, trip.currency, formatOptions);
      const paidBadge = transfer.paid ? ' ✅ (оплачено)' : '';
      lines.push(`• ${fromName} → ${toName}: ${amountText}${paidBadge}`);
    }
  }

  if (categoryTotals.length > 0) {
    lines.push('', '📊 По категориям:');
    for (const item of categoryTotals) {
      const meta = getCategoryMeta(item.category);
      const amountText = formatCents(item.amountCents, trip.currency, formatOptions);
      lines.push(`• ${meta.label}: ${amountText} (${item.percentage}%)`);
    }
  }

  return lines.join('\n');
}
