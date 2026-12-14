import { useMemo, useState } from 'react';
import {
  Calculator,
  Calendar,
  CheckCircle2,
  Copy,
  Plus,
  Receipt,
  RotateCcw,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ExpenseList } from '../components/ExpenseList';
import { ExpenseSheet, type ExpenseSheetSavePayload } from '../components/ExpenseSheet';
import { ParticipantsPanel, copyTripInviteLink } from '../components/ParticipantsPanel';
import { formatCents } from '../domain/currency';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { useApp } from '../store/AppContext';
import type { Expense } from '../types';

function formatDisplayDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) {
    return isoDate;
  }
  return `${match[3]}.${match[2]}.${match[1]}`;
}

function pluralizeParticipants(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) {
    return `${count} участник`;
  }
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} участника`;
  }
  return `${count} участников`;
}

/** Active trip workspace: summary header, expense entry/list, participants, and responsive layout. */
export function TripDetailPage() {
  const {
    activeBundle,
    friendSuggestions,
    addExpense,
    updateExpense,
    deleteExpense,
    addParticipant,
    removeParticipant,
    updateTripStatus,
  } = useApp();

  const isDesktop = useMediaQuery('(min-width: 1024px)', false);

  const [isExpenseSheetOpen, setIsExpenseSheetOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [activeTab, setActiveTab] = useState('expenses');

  const activeParticipants = useMemo(
    () => (activeBundle ? activeBundle.participants.filter((p) => !p.deleted) : []),
    [activeBundle],
  );

  const activeExpenses = useMemo(
    () => (activeBundle ? activeBundle.expenses.filter((e) => !e.deleted) : []),
    [activeBundle],
  );

  const totalCents = useMemo(
    () => activeExpenses.reduce((sum, item) => sum + item.amountCents, 0),
    [activeExpenses],
  );

  if (!activeBundle) {
    return null;
  }

  const { trip } = activeBundle;
  const isCompleted = trip.status === 'completed';
  const formattedTotal = formatCents(totalCents, trip.currency, {
    roundToWhole: totalCents % 100 === 0,
  });

  const openCreateExpense = () => {
    setEditingExpense(null);
    setIsExpenseSheetOpen(true);
  };

  const openEditExpense = (expense: Expense) => {
    setEditingExpense(expense);
    setIsExpenseSheetOpen(true);
  };

  const handleSaveExpense = async (payload: ExpenseSheetSavePayload) => {
    if (editingExpense) {
      await updateExpense({
        id: editingExpense.id,
        ...payload,
      });
      toast.success('Трата обновлена');
      return;
    }

    await addExpense(payload);
    toast.success('Трата добавлена');
  };

  const handleDeleteExpense = async (expenseId: string) => {
    await deleteExpense(expenseId);
    toast.success('Трата удалена');
  };

  const handleToggleTripStatus = async () => {
    const nextStatus = isCompleted ? 'active' : 'completed';
    await updateTripStatus(trip.id, nextStatus);
    toast.success(
      nextStatus === 'completed' ? 'Вылазка отмечена завершённой' : 'Вылазка возвращена в активные',
    );
  };

  const handleCopyLink = async () => {
    try {
      await copyTripInviteLink(trip.joinCode);
    } catch {
      toast.error('Не удалось скопировать ссылку');
    }
  };

  const settlementPlaceholder = (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Calculator className="h-4 w-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
          <span>Расчёт долгов</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm text-muted-foreground">
        <p>
          Учтено трат: <strong className="text-foreground tabular-nums">{activeExpenses.length}</strong>{' '}
          на общую сумму <strong className="text-foreground tabular-nums">{formattedTotal}</strong>.
        </p>
        <p>Подробная схема переводов и разбивка по категориям будут доступны в блоке расчётов.</p>
      </CardContent>
    </Card>
  );

  return (
    <div className={isDesktop ? 'space-y-6' : 'space-y-5 pb-24'}>
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="truncate text-xl">{trip.title}</CardTitle>
                <Badge variant={isCompleted ? 'secondary' : 'teal'}>
                  {isCompleted ? 'Завершена' : 'Активная'}
                </Badge>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Calendar
                    className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400"
                    aria-hidden="true"
                  />
                  {formatDisplayDate(trip.date)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Users
                    className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400"
                    aria-hidden="true"
                  />
                  {pluralizeParticipants(activeParticipants.length)}
                </span>
              </div>
            </div>

            <div className="text-right">
              <p className="text-xs font-medium text-muted-foreground">Всего потрачено</p>
              <p className="text-2xl font-extrabold tracking-tight text-foreground tabular-nums">
                {formattedTotal}
              </p>
            </div>
          </div>
        </CardHeader>

        <CardContent className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="amber" className="rounded-lg px-2.5 py-1 font-mono tabular-nums">
              Код: {trip.joinCode}
            </Badge>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleCopyLink()}
              className="whitespace-nowrap"
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
              <span>Скопировать ссылку</span>
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isDesktop ? (
              <Button type="button" onClick={openCreateExpense}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Добавить трату</span>
              </Button>
            ) : null}

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleToggleTripStatus()}
              className="whitespace-nowrap"
            >
              {isCompleted ? (
                <>
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Вернуть в активные</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                  <span>Завершить вылазку</span>
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {isDesktop ? (
        <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
          <div className="space-y-6 lg:col-span-7">
            <section className="space-y-3">
              <h2 className="text-sm font-bold tracking-wide text-muted-foreground uppercase">
                Траты ({activeExpenses.length})
              </h2>
              <ExpenseList
                expenses={activeExpenses}
                participants={activeParticipants}
                currency={trip.currency}
                onSelectExpense={openEditExpense}
                onAddExpenseClick={openCreateExpense}
              />
            </section>

            <section className="space-y-3">
              <h2 className="text-sm font-bold tracking-wide text-muted-foreground uppercase">
                Участники
              </h2>
              <ParticipantsPanel
                participants={activeParticipants}
                expenses={activeExpenses}
                joinCode={trip.joinCode}
                friendSuggestions={friendSuggestions}
                onAddParticipant={addParticipant}
                onRemoveParticipant={removeParticipant}
              />
            </section>
          </div>

          <div className="lg:col-span-5">{settlementPlaceholder}</div>
        </div>
      ) : (
        <>
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList>
              <TabsTrigger value="expenses">
                <Receipt className="h-4 w-4" aria-hidden="true" />
                <span>Траты</span>
              </TabsTrigger>
              <TabsTrigger value="settlement">
                <Calculator className="h-4 w-4" aria-hidden="true" />
                <span>Расчёт</span>
              </TabsTrigger>
              <TabsTrigger value="participants">
                <Users className="h-4 w-4" aria-hidden="true" />
                <span>Участники</span>
              </TabsTrigger>
            </TabsList>

            <TabsContent value="expenses">
              <ExpenseList
                expenses={activeExpenses}
                participants={activeParticipants}
                currency={trip.currency}
                onSelectExpense={openEditExpense}
                onAddExpenseClick={openCreateExpense}
              />
            </TabsContent>

            <TabsContent value="settlement">{settlementPlaceholder}</TabsContent>

            <TabsContent value="participants">
              <ParticipantsPanel
                participants={activeParticipants}
                expenses={activeExpenses}
                joinCode={trip.joinCode}
                friendSuggestions={friendSuggestions}
                onAddParticipant={addParticipant}
                onRemoveParticipant={removeParticipant}
              />
            </TabsContent>
          </Tabs>

          <div className="fixed inset-x-0 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-5xl px-4 pointer-events-none">
            <div className="flex justify-end">
              <Button
                type="button"
                onClick={openCreateExpense}
                className="pointer-events-auto rounded-full px-5 shadow-lg"
              >
                <Plus className="h-5 w-5" aria-hidden="true" />
                <span>Добавить трату</span>
              </Button>
            </div>
          </div>
        </>
      )}

      <ExpenseSheet
        isOpen={isExpenseSheetOpen}
        onClose={() => {
          setIsExpenseSheetOpen(false);
          setEditingExpense(null);
        }}
        currency={trip.currency}
        participants={activeParticipants}
        expense={editingExpense}
        onSave={handleSaveExpense}
        onDelete={editingExpense ? handleDeleteExpense : undefined}
      />
    </div>
  );
}
