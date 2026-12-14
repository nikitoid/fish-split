import { memo, useId, useMemo, useState, type FormEvent } from 'react';
import { Copy, Plus, Share2, Trash2, UserPlus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { getInitials } from '@/lib/utils';
import type { Expense, FriendSuggestion, Participant } from '../types';

export interface ParticipantsPanelProps {
  participants: Participant[];
  expenses: Expense[];
  joinCode: string;
  friendSuggestions: FriendSuggestion[];
  onAddParticipant: (name: string) => Promise<Participant>;
  onRemoveParticipant: (participantId: string) => Promise<void>;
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

/** Trip participant manager, quick friend picker, and join-code invite block. */
export const ParticipantsPanel = memo(function ParticipantsPanel({
  participants,
  expenses,
  joinCode,
  friendSuggestions,
  onAddParticipant,
  onRemoveParticipant,
}: ParticipantsPanelProps) {
  const newNameInputId = useId();
  const [nameInput, setNameInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const activeParticipants = useMemo(
    () => participants.filter((participant) => !participant.deleted),
    [participants],
  );

  const participantIdsInExpenses = useMemo(() => {
    const used = new Set<string>();
    for (const expense of expenses) {
      if (expense.deleted) {
        continue;
      }
      used.add(expense.payerId);
      for (const participantId of expense.participantIds) {
        used.add(participantId);
      }
    }
    return used;
  }, [expenses]);

  const availableSuggestions = useMemo(() => {
    const existingNames = new Set(
      activeParticipants.map((participant) => participant.name.toLocaleLowerCase('ru-RU')),
    );
    return friendSuggestions.filter(
      (friend) => !existingNames.has(friend.name.toLocaleLowerCase('ru-RU')),
    );
  }, [activeParticipants, friendSuggestions]);

  const handleAddName = async (rawName: string) => {
    const trimmed = rawName.trim().replace(/\s+/g, ' ');
    if (!trimmed) {
      setError('Введите имя участника');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      await onAddParticipant(trimmed);
      setNameInput('');
      toast.success(`Добавлен участник ${trimmed}`);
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

  return (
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
            <div>
              <p className="text-xs text-muted-foreground">Код приглашения</p>
              <p className="font-mono text-lg font-bold tracking-wider text-foreground tabular-nums">
                {joinCode}
              </p>
            </div>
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
          <form onSubmit={handleSubmit} className="flex flex-col gap-2">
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

              return (
                <li
                  key={participant.id}
                  className="flex min-h-[44px] items-center justify-between gap-2.5 rounded-xl border border-border bg-surface-2/50 px-3 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar size="sm" aria-hidden="true">
                      <AvatarFallback className="bg-primary/12 text-[11px] font-bold text-primary">
                        {getInitials(participant.name)}
                      </AvatarFallback>
                    </Avatar>
                    <span className="truncate text-sm font-semibold text-foreground">
                      {participant.name}
                    </span>
                    {isUsedInExpenses ? (
                      <Badge variant="secondary" className="shrink-0">
                        В тратах
                      </Badge>
                    ) : null}
                  </div>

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
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
});
