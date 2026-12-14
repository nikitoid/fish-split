import { memo, useId, useMemo, useState, type FormEvent } from 'react';
import { Copy, Plus, Receipt, Share2, Trash2, UserPlus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { getInitials } from '@/lib/utils';
import { copyTripJoinCode } from '@/lib/clipboard';
import { getSharedExpenseIds } from '../domain/participantExpenses';
import type { AddParticipantOptions } from '../store/AppContext';
import type { CurrencyCode, Expense, FriendSuggestion, Participant } from '../types';
import { ParticipantExpensesSheet } from './ParticipantExpensesSheet';

export interface ParticipantsPanelProps {
  participants: Participant[];
  expenses: Expense[];
  currency: CurrencyCode;
  joinCode: string;
  friendSuggestions: FriendSuggestion[];
  onAddParticipant: (name: string, options?: AddParticipantOptions) => Promise<Participant>;
  onRemoveParticipant: (participantId: string) => Promise<void>;
  onUpdateParticipantExpenses: (
    participantId: string,
    selectedExpenseIds: string[],
  ) => Promise<number>;
}

function pluralizeSharedExpenses(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) {
    return `${count} общую трату`;
  }
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} общие траты`;
  }
  return `${count} общих трат`;
}

/** Builds a shareable invite link containing ?join=CODE and copies it to clipboard. */
export async function copyTripInviteLink(joinCode: string): Promise<void> {
  const url = `${window.location.origin}${window.location.pathname}?join=${joinCode}`;
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(url);
    toast.success('Ссылка приглашения скопирована');
    return;
  }
  toast.info(`Код приглашения: ${joinCode}`);
}

/** Trip participant manager, quick friend picker, expense participation editor, and invite block. */
export const ParticipantsPanel = memo(function ParticipantsPanel({
  participants,
  expenses,
  currency,
  joinCode,
  friendSuggestions,
  onAddParticipant,
  onRemoveParticipant,
  onUpdateParticipantExpenses,
}: ParticipantsPanelProps) {
  const newNameInputId = useId();
  const sharedCheckboxId = useId();
  const [nameInput, setNameInput] = useState('');
  const [includeInSharedExpenses, setIncludeInSharedExpenses] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [managingParticipantId, setManagingParticipantId] = useState<string | null>(null);
  const [isExpensesSheetOpen, setIsExpensesSheetOpen] = useState(false);
  const [hasOpenedExpensesSheet, setHasOpenedExpensesSheet] = useState(false);

  const activeParticipants = useMemo(
    () => participants.filter((participant) => !participant.deleted),
    [participants],
  );

  const activeExpenses = useMemo(
    () => expenses.filter((expense) => !expense.deleted),
    [expenses],
  );

  const sharedExpenseIds = useMemo(
    () => getSharedExpenseIds(activeExpenses, activeParticipants),
    [activeExpenses, activeParticipants],
  );

  const { participantIdsInExpenses, shareCountByParticipantId } = useMemo(() => {
    const used = new Set<string>();
    const counts = new Map<string, number>();

    for (const expense of activeExpenses) {
      used.add(expense.payerId);
      const uniqueRecipients = new Set(expense.participantIds);
      for (const participantId of uniqueRecipients) {
        used.add(participantId);
        counts.set(participantId, (counts.get(participantId) ?? 0) + 1);
      }
    }

    return {
      participantIdsInExpenses: used,
      shareCountByParticipantId: counts,
    };
  }, [activeExpenses]);

  const availableSuggestions = useMemo(() => {
    const existingNames = new Set(
      activeParticipants.map((participant) => participant.name.toLocaleLowerCase('ru-RU')),
    );
    return friendSuggestions.filter(
      (friend) => !existingNames.has(friend.name.toLocaleLowerCase('ru-RU')),
    );
  }, [activeParticipants, friendSuggestions]);

  const managingParticipant = useMemo(
    () => activeParticipants.find((p) => p.id === managingParticipantId) ?? null,
    [activeParticipants, managingParticipantId],
  );

  const openParticipantExpenses = (participantId: string) => {
    setManagingParticipantId(participantId);
    setIsExpensesSheetOpen(true);
    setHasOpenedExpensesSheet(true);
  };

  const closeParticipantExpenses = () => {
    setIsExpensesSheetOpen(false);
  };

  const handleAddName = async (rawName: string) => {
    const trimmed = rawName.trim().replace(/\s+/g, ' ');
    if (!trimmed) {
      setError('Введите имя участника');
      return;
    }

    const shouldIncludeInShared = sharedExpenseIds.length > 0 && includeInSharedExpenses;
    const sharedCount = shouldIncludeInShared ? sharedExpenseIds.length : 0;

    setError(null);
    setIsSubmitting(true);
    try {
      await onAddParticipant(trimmed, {
        includeInSharedExpenses: shouldIncludeInShared,
      });
      setNameInput('');
      if (sharedCount > 0) {
        toast.success(
          `Добавлен участник ${trimmed} (включён в ${pluralizeSharedExpenses(sharedCount)})`,
        );
      } else {
        toast.success(`Добавлен участник ${trimmed}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось добавить участника');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void handleAddName(nameInput);
  };

  const handleRemove = async (participant: Participant) => {
    setError(null);
    try {
      await onRemoveParticipant(participant.id);
      toast.success(`Участник ${participant.name} удалён`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось удалить участника');
    }
  };

  const handleCopyInvite = async () => {
    try {
      await copyTripInviteLink(joinCode);
    } catch {
      toast.error('Не удалось скопировать ссылку приглашения');
    }
  };

  const handleCopyCode = async () => {
    try {
      await copyTripJoinCode(joinCode);
    } catch {
      toast.error('Не удалось скопировать код');
    }
  };

  return (
    <>
      <div className="flex flex-col gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Share2 className="size-4 text-primary" aria-hidden="true" />
              <span>Совместный доступ</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-2/80 px-3.5 py-2.5">
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                aria-label={`Скопировать код ${joinCode}`}
                title="Нажмите, чтобы скопировать код"
                className="group flex min-h-[44px] cursor-pointer flex-col items-start rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-surface-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="text-xs text-muted-foreground">Код приглашения</span>
                <span className="inline-flex items-center gap-1.5 font-mono text-lg font-bold tracking-wider text-foreground tabular-nums">
                  <span>{joinCode}</span>
                  <Copy
                    className="size-3.5 text-muted-foreground transition-colors group-hover:text-primary"
                    aria-hidden="true"
                  />
                </span>
              </button>
              <Button
                type="button"
                variant="outline"
                onClick={() => void handleCopyInvite()}
                className="max-w-full whitespace-normal text-left sm:whitespace-nowrap"
              >
                <Copy data-icon="inline-start" aria-hidden="true" />
                <span>Скопировать ссылку приглашения</span>
              </Button>
            </div>
            <Separator className="bg-border/70" />
            <p className="text-xs text-muted-foreground">
              Отправьте ссылку друзьям — они подключатся к вылазке и смогут вносить свои траты.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="size-4 text-primary" aria-hidden="true" />
              <span>Участники ({activeParticipants.length})</span>
            </CardTitle>
          </CardHeader>

          <CardContent className="flex flex-col gap-4">
            <form onSubmit={handleSubmit} className="flex flex-col gap-2.5">
              <Label htmlFor={newNameInputId}>Имя нового участника</Label>
              <div className="flex gap-2">
                <Input
                  id={newNameInputId}
                  type="text"
                  value={nameInput}
                  onChange={(e) => {
                    setNameInput(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Например, Алексей"
                  className="min-w-0 flex-1"
                />
                <Button type="submit" disabled={isSubmitting} className="shrink-0">
                  <UserPlus data-icon="inline-start" aria-hidden="true" />
                  <span>Добавить</span>
                </Button>
              </div>

              {sharedExpenseIds.length > 0 ? (
                <label
                  htmlFor={sharedCheckboxId}
                  className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-xl border border-border bg-surface-2/60 px-3 py-2.5 transition-colors hover:bg-surface-2"
                >
                  <Checkbox
                    id={sharedCheckboxId}
                    checked={includeInSharedExpenses}
                    onCheckedChange={(checked) => setIncludeInSharedExpenses(checked === true)}
                    className="mt-0.5"
                  />
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-sm font-medium text-foreground tabular-nums">
                      Включить в общие траты ({sharedExpenseIds.length})
                    </span>
                    {sharedExpenseIds.length < activeExpenses.length ? (
                      <span className="text-xs text-muted-foreground">
                        Индивидуальные траты не изменятся
                      </span>
                    ) : null}
                  </div>
                </label>
              ) : null}
            </form>

            {availableSuggestions.length > 0 ? (
              <div className="flex flex-col gap-1.5">
                <p className="text-xs font-medium text-muted-foreground">
                  Быстрый выбор из прошлых поездок:
                </p>
                <div className="flex flex-wrap gap-2">
                  {availableSuggestions.map((friend) => (
                    <Button
                      key={friend.name}
                      type="button"
                      variant="outline"
                      disabled={isSubmitting}
                      onClick={() => void handleAddName(friend.name)}
                      aria-label={`Добавить друга ${friend.name}`}
                      className="rounded-full bg-surface-2/80 px-3 py-1.5 font-medium hover:border-secondary hover:bg-accent hover:text-accent-foreground"
                    >
                      <Plus
                        className="text-accent-foreground"
                        data-icon="inline-start"
                        aria-hidden="true"
                      />
                      <span>{friend.name}</span>
                    </Button>
                  ))}
                </div>
              </div>
            ) : null}

            {error ? (
              <p
                role="alert"
                className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm font-medium text-destructive"
              >
                {error}
              </p>
            ) : null}

            <Separator className="bg-border/70" />

            <ul className="flex flex-col gap-2">
              {activeParticipants.map((participant) => {
                const isOnlyParticipant = activeParticipants.length <= 1;
                const isUsedInExpenses = participantIdsInExpenses.has(participant.id);
                const cannotRemove = isOnlyParticipant || isUsedInExpenses;
                const shareCount = shareCountByParticipantId.get(participant.id) ?? 0;

                return (
                  <li
                    key={participant.id}
                    className="flex min-h-[44px] items-center justify-between gap-2 rounded-xl border border-border bg-surface-2/50 px-3 py-2"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <Avatar size="sm" aria-hidden="true">
                        <AvatarFallback className="bg-primary/12 text-[11px] font-bold text-primary">
                          {getInitials(participant.name)}
                        </AvatarFallback>
                      </Avatar>
                      <span className="truncate text-sm font-semibold text-foreground">
                        {participant.name}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {activeExpenses.length > 0 ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openParticipantExpenses(participant.id)}
                          aria-label={`Настроить участие в тратах для ${participant.name}`}
                          className="min-h-[44px] shrink-0 rounded-xl px-2.5 text-xs font-semibold tabular-nums"
                        >
                          <Receipt
                            className="size-3.5 text-primary"
                            data-icon="inline-start"
                            aria-hidden="true"
                          />
                          <span>
                            Траты: {shareCount}/{activeExpenses.length}
                          </span>
                        </Button>
                      ) : null}

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={cannotRemove}
                        onClick={() => void handleRemove(participant)}
                        aria-label={`Удалить участника ${participant.name}`}
                        title={
                          isOnlyParticipant
                            ? 'В поездке должен остаться хотя бы один участник'
                            : isUsedInExpenses
                              ? 'Нельзя удалить участника, пока он участвует в тратах'
                              : `Удалить участника ${participant.name}`
                        }
                        className="shrink-0 text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      </div>

      {hasOpenedExpensesSheet ? (
        <ParticipantExpensesSheet
          isOpen={isExpensesSheetOpen}
          onClose={closeParticipantExpenses}
          participant={managingParticipant}
          participants={activeParticipants}
          expenses={activeExpenses}
          currency={currency}
          onSave={onUpdateParticipantExpenses}
        />
      ) : null}
    </>
  );
});
