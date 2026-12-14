import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, ArrowRight, Check, CheckCircle2, Share2, Users } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { toast } from 'sonner';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Separator } from '@/components/ui/separator';
import { cn, getInitials } from '@/lib/utils';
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
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <ArrowLeftRight className="size-4 text-primary" aria-hidden="true" />
              <span>Переводы</span>
            </CardTitle>

            {transfersWithStatus.length > 0 ? (
              <Badge variant={paidCount === transfersWithStatus.length ? 'teal' : 'secondary'}>
                Оплачено {paidCount} из {transfersWithStatus.length}
              </Badge>
            ) : null}
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-3">
          {transfersWithStatus.length === 0 ? (
            <div className="flex flex-col items-center rounded-2xl border border-dashed border-border bg-surface-2/50 px-4 py-6 text-center">
              <CheckCircle2 className="mb-2 size-8 text-primary" aria-hidden="true" />
              <p className="text-sm font-bold text-foreground">Все в расчёте</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Переводы не требуются — балансы участников равны.
              </p>
            </div>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {transfersWithStatus.map((transfer) => {
                const fromName = nameById.get(transfer.fromId) ?? 'Участник';
                const toName = nameById.get(transfer.toId) ?? 'Участник';
                const checkboxId = `payment-${transfer.paymentId}`;

                return (
                  <motion.li
                    layout
                    transition={{ duration: 0.2 }}
                    key={transfer.paymentId}
                    data-paid={transfer.paid ? 'true' : 'false'}
                    className={cn(
                      'flex min-h-[56px] items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-all duration-200',
                      transfer.paid
                        ? 'border-primary/35 bg-primary/8'
                        : 'border-border bg-surface-1 shadow-elevation-1 hover:border-primary/30',
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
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
                      <div className="flex shrink-0 items-center gap-1" aria-hidden="true">
                        <Avatar className="size-7">
                          <AvatarFallback
                            className={cn(
                              'text-[10px] font-bold transition-colors',
                              transfer.paid
                                ? 'bg-primary/15 text-primary'
                                : 'bg-surface-2 text-foreground',
                            )}
                          >
                            {getInitials(fromName)}
                          </AvatarFallback>
                        </Avatar>
                        <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" />
                        <Avatar className="size-7">
                          <AvatarFallback className="bg-primary/14 text-[10px] font-bold text-primary">
                            {getInitials(toName)}
                          </AvatarFallback>
                        </Avatar>
                      </div>
                      <label
                        htmlFor={checkboxId}
                        className={cn(
                          'cursor-pointer truncate text-sm font-semibold transition-colors',
                          transfer.paid
                            ? 'text-muted-foreground line-through'
                            : 'text-foreground',
                        )}
                      >
                        {fromName} → {toName}
                      </label>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span
                        className={cn(
                          'text-sm font-bold tabular-nums transition-colors',
                          transfer.paid
                            ? 'text-muted-foreground line-through'
                            : 'text-foreground',
                        )}
                      >
                        {formatAmount(transfer.amountCents)}
                      </span>
                      <Badge variant={transfer.paid ? 'teal' : 'amber'} className="px-2 py-0">
                        {transfer.paid ? 'Оплачено' : 'К оплате'}
                      </Badge>
                    </div>
                  </motion.li>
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
            <AnimatePresence mode="wait" initial={false}>
              {copied ? (
                <motion.span
                  key="copied"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.15 }}
                  className="inline-flex items-center gap-2"
                >
                  <Check data-icon="inline-start" className="text-primary" aria-hidden="true" />
                  <span role="status">Скопировано</span>
                </motion.span>
              ) : (
                <motion.span
                  key="share"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.15 }}
                  className="inline-flex items-center gap-2"
                >
                  <Share2 data-icon="inline-start" aria-hidden="true" />
                  <span>Поделиться итогами</span>
                </motion.span>
              )}
            </AnimatePresence>
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="size-4 text-primary" aria-hidden="true" />
            <span>Балансы участников</span>
          </CardTitle>
        </CardHeader>

        <CardContent className="flex flex-col gap-2">
          {summaries.length === 0 ? (
            <p className="text-sm text-muted-foreground">Нет активных участников.</p>
          ) : (
            <ul className="flex flex-col">
              {summaries.map((summary, index) => {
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
                  <li key={summary.participantId}>
                    {index > 0 ? <Separator /> : null}
                    <div className="flex min-h-[52px] items-center justify-between gap-3 py-2.5">
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar className="size-9 shrink-0" aria-hidden="true">
                          <AvatarFallback className="bg-primary/12 text-xs font-bold text-primary">
                            {getInitials(summary.name)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-foreground">
                            {summary.name}
                          </p>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            Потратил: {formattedPaid} · Доля: {formattedShare}
                          </p>
                        </div>
                      </div>

                      <Badge variant={badgeVariant} className="shrink-0 tabular-nums">
                        {balanceLabel}
                      </Badge>
                    </div>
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
