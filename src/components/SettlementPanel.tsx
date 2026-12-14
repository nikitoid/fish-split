import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, Check, CheckCircle2, Share2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { formatCents } from '../domain/currency';
import {
  calculateOptimalTransfers,
  calculateParticipantSummaries,
  mergeTransfersWithPayments,
} from '../domain/settlement';
import { buildTripSummaryText } from '../domain/shareText';
import type { TogglePaymentInput } from '../store/AppContext';
import type { TripBundle } from '../types';

export interface SettlementPanelProps {
  bundle: TripBundle;
  roundSettlements: boolean;
  onTogglePayment: (input: TogglePaymentInput) => Promise<unknown> | void;
}

/** Displays optimal settlement transfers, participant balance breakdown, and share action. */
export function SettlementPanel({
  bundle,
  roundSettlements,
  onTogglePayment,
}: SettlementPanelProps) {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== undefined) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const nameById = useMemo(
    () =>
      new Map(
        bundle.participants
          .filter((participant) => !participant.deleted)
          .map((participant) => [participant.id, participant.name]),
      ),
    [bundle.participants],
  );

  const summaries = useMemo(
    () => calculateParticipantSummaries(bundle.participants, bundle.expenses),
    [bundle.participants, bundle.expenses],
  );

  const transfers = useMemo(
    () => calculateOptimalTransfers(summaries, { roundToWhole: roundSettlements }),
    [summaries, roundSettlements],
  );

  const transfersWithStatus = useMemo(
    () => mergeTransfersWithPayments(transfers, bundle.payments, bundle.trip.id),
    [transfers, bundle.payments, bundle.trip.id],
  );

  const paidCount = useMemo(
    () => transfersWithStatus.filter((transfer) => transfer.paid).length,
    [transfersWithStatus],
  );

  const formatAmount = (cents: number) =>
    formatCents(cents, bundle.trip.currency, { roundToWhole: roundSettlements });

  const markCopied = () => {
    setCopied(true);
    if (copyTimerRef.current !== undefined) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      setCopied(false);
    }, 2500);
    toast.success('Итоги скопированы');
  };

  const handleShare = async () => {
    const text = buildTripSummaryText(bundle, { roundToWhole: roundSettlements });

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Fish&Split — ${bundle.trip.title}`,
          text,
        });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }
      }
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        markCopied();
        return;
      } catch {
        toast.error('Не удалось скопировать итоги');
        return;
      }
    }

    toast.error('Функция шаринга недоступна');
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <ArrowLeftRight
                className="h-4 w-4 text-teal-700 dark:text-teal-400"
                aria-hidden="true"
              />
              <span>Переводы</span>
            </CardTitle>

            {transfersWithStatus.length > 0 ? (
              <Badge variant={paidCount === transfersWithStatus.length ? 'teal' : 'secondary'}>
                Оплачено {paidCount} из {transfersWithStatus.length}
              </Badge>
            ) : null}
          </div>
        </CardHeader>

        <CardContent className="space-y-3">
          {transfersWithStatus.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-muted/40 px-4 py-6 text-center">
              <CheckCircle2
                className="mx-auto mb-2 h-8 w-8 text-teal-700 dark:text-teal-400"
                aria-hidden="true"
              />
              <p className="text-sm font-bold text-foreground">Все в расчёте</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Переводы не требуются — балансы участников равны.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {transfersWithStatus.map((transfer) => {
                const fromName = nameById.get(transfer.fromId) ?? 'Участник';
                const toName = nameById.get(transfer.toId) ?? 'Участник';
                const checkboxId = `payment-${transfer.paymentId}`;

                return (
                  <li
                    key={transfer.paymentId}
                    data-paid={transfer.paid ? 'true' : 'false'}
                    className={
                      transfer.paid
                        ? 'flex min-h-[56px] items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50/70 px-3.5 py-2.5 transition-colors duration-150 dark:border-teal-800 dark:bg-teal-950/40'
                        : 'flex min-h-[56px] items-center justify-between gap-3 rounded-xl border border-border bg-card px-3.5 py-2.5 transition-colors duration-150'
                    }
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Checkbox
                        id={checkboxId}
                        checked={transfer.paid}
                        onCheckedChange={() =>
                          void onTogglePayment({
                            fromId: transfer.fromId,
                            toId: transfer.toId,
                            amountCents: transfer.amountCents,
                          })
                        }
                        aria-label={`Отметить перевод ${fromName} → ${toName} как оплаченный`}
                      />
                      <label
                        htmlFor={checkboxId}
                        className={
                          transfer.paid
                            ? 'cursor-pointer truncate text-sm font-semibold text-muted-foreground line-through'
                            : 'cursor-pointer truncate text-sm font-semibold text-foreground'
                        }
                      >
                        {fromName} → {toName}
                      </label>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span
                        className={
                          transfer.paid
                            ? 'text-sm font-bold tabular-nums text-muted-foreground line-through'
                            : 'text-sm font-bold tabular-nums text-foreground'
                        }
                      >
                        {formatAmount(transfer.amountCents)}
                      </span>
                      <Badge variant={transfer.paid ? 'teal' : 'amber'} className="px-2 py-0">
                        {transfer.paid ? 'Оплачено' : 'К оплате'}
                      </Badge>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <Button
            type="button"
            variant="outline"
            onClick={() => void handleShare()}
            className="w-full"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                <span role="status">Скопировано</span>
              </>
            ) : (
              <>
                <Share2 className="h-4 w-4" aria-hidden="true" />
                <span>Поделиться итогами</span>
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
            <span>Балансы участников</span>
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-2">
          {summaries.length === 0 ? (
            <p className="text-sm text-muted-foreground">Нет активных участников.</p>
          ) : (
            <ul className="space-y-2">
              {summaries.map((summary) => {
                const formattedPaid = formatAmount(summary.paidCents);
                const formattedShare = formatAmount(summary.shareCents);
                const formattedBalance = formatAmount(summary.balanceCents);
                const isZero =
                  summary.balanceCents === 0 ||
                  formattedBalance.startsWith('0 ') ||
                  formattedBalance.startsWith('0,00 ');

                let badgeVariant: 'teal' | 'destructive' | 'secondary' = 'secondary';
                let balanceLabel = formattedBalance;

                if (!isZero && summary.balanceCents > 0) {
                  badgeVariant = 'teal';
                  balanceLabel = `+${formattedBalance}`;
                } else if (!isZero && summary.balanceCents < 0) {
                  badgeVariant = 'destructive';
                  balanceLabel = formattedBalance;
                }

                return (
                  <li
                    key={summary.participantId}
                    className="flex min-h-[44px] items-center justify-between gap-3 rounded-xl border border-border/80 bg-muted/35 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-foreground">{summary.name}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        Потратил: {formattedPaid} · Доля: {formattedShare}
                      </p>
                    </div>

                    <Badge variant={badgeVariant} className="shrink-0 tabular-nums">
                      {balanceLabel}
                    </Badge>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
