import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calculator,
  Calendar,
  CheckCircle2,
  Copy,
  Download,
  Plus,
  Receipt,
  RotateCcw,
  Trash2,
  Users,
} from 'lucide-react';
import { m, useReducedMotion } from 'motion/react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { downloadJsonFile } from '@/lib/fileTransfer';
import { copyTripJoinCode } from '@/lib/clipboard';
import { lazyWithPreload, scheduleIdlePreload } from '@/lib/lazyPreload';
import { CategoryBreakdown } from '../components/CategoryBreakdown';
import { DeleteTripDialog } from '../components/DeleteTripDialog';
import { ExpenseList } from '../components/ExpenseList';
import type { ExpenseSheetSavePayload } from '../components/ExpenseSheet';
import { ParticipantsPanel, copyTripInviteLink } from '../components/ParticipantsPanel';
import { SettlementPanel } from '../components/SettlementPanel';
import {
  FloatingActionButton,
  SPRING_TRANSITION,
} from '../components/motion/MotionPrimitives';
import { formatCents } from '../domain/currency';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { useAppActions, useAppData } from '../store/AppContext';
import type { Expense } from '../types';

const LazyExpenseSheet = lazyWithPreload(() =>
  import('../components/ExpenseSheet').then((m) => ({ default: m.ExpenseSheet })),
);

function useMountedOnce(isOpen: boolean): boolean {
  const [hasOpened, setHasOpened] = useState(isOpen);

  useEffect(() => {
    if (isOpen) {
      setHasOpened(true);
    }
  }, [isOpen]);

  return hasOpened || isOpen;
}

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
  const { activeBundle, settings, friendSuggestions } = useAppData();
  const {
    addExpense,
    updateExpense,
    deleteExpense,
    addParticipant,
    removeParticipant,
    updateParticipantExpenses,
    togglePaymentStatus,
    updateTripStatus,
    deleteTrip,
    exportTrip,
  } = useAppActions();

  const isDesktop = useMediaQuery('(min-width: 1024px)', false);
  const prefersReducedMotion = useReducedMotion();

  const [isExpenseSheetOpen, setIsExpenseSheetOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [activeTab, setActiveTab] = useState('expenses');
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

  const shouldMountExpenseSheet = useMountedOnce(isExpenseSheetOpen);

  useEffect(() => scheduleIdlePreload([() => LazyExpenseSheet.preload()]), []);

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

  const openCreateExpense = useCallback(() => {
    setEditingExpense(null);
    setIsExpenseSheetOpen(true);
  }, []);

  const openEditExpense = useCallback((expense: Expense) => {
    setEditingExpense(expense);
    setIsExpenseSheetOpen(true);
  }, []);

  const handleCloseExpenseSheet = useCallback(() => {
    setIsExpenseSheetOpen(false);
    setEditingExpense(null);
  }, []);

  const handleSaveExpense = useCallback(
    async (payload: ExpenseSheetSavePayload) => {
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
    },
    [addExpense, editingExpense, updateExpense],
  );

  const handleDeleteExpense = useCallback(
    async (expenseId: string) => {
      await deleteExpense(expenseId);
      toast.success('Трата удалена');
    },
    [deleteExpense],
  );

  if (!activeBundle) {
    return null;
  }

  const { trip } = activeBundle;
  const isCompleted = trip.status === 'completed';
  const formattedTotal = formatCents(totalCents, trip.currency, {
    roundToWhole: totalCents % 100 === 0,
  });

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

  const handleCopyCode = async () => {
    try {
      await copyTripJoinCode(trip.joinCode);
    } catch {
      toast.error('Не удалось скопировать код');
    }
  };

  const handleDeleteTrip = async (targetTrip: typeof trip) => {
    await deleteTrip(targetTrip.id);
    toast.success('Вылазка удалена');
  };

  const handleExportTrip = async () => {
    try {
      const { filename, json } = await exportTrip(trip.id);
      downloadJsonFile(json, filename);
      toast.success('Вылазка сохранена в JSON');
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Не удалось экспортировать вылазку',
      );
    }
  };

  const settlementSection = (
    <div className="flex flex-col gap-4">
      <SettlementPanel
        bundle={activeBundle}
        roundSettlements={settings.roundSettlements}
        onTogglePayment={togglePaymentStatus}
      />
      <CategoryBreakdown
        expenses={activeExpenses}
        currency={trip.currency}
        roundSettlements={settings.roundSettlements}
      />
    </div>
  );

  const tabPanelAnimation = prefersReducedMotion
    ? { initial: false, animate: { opacity: 1 }, transition: { duration: 0.01 } }
    : {
        initial: { opacity: 0, y: 6 },
        animate: { opacity: 1, y: 0 },
        transition: SPRING_TRANSITION,
      };

  return (
    <div className={isDesktop ? 'flex flex-col gap-6' : 'flex flex-col gap-5 pb-24'}>
      <Card className="overflow-hidden bg-surface-2 bg-gradient-to-br from-primary/10 via-surface-2 to-accent/15 shadow-elevation-2">
        <CardHeader className="pb-3.5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex min-w-0 flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="truncate text-xl font-extrabold tracking-tight">
                  {trip.title}
                </CardTitle>
                <Badge variant={isCompleted ? 'secondary' : 'teal'}>
                  {isCompleted ? 'Завершена' : 'Активная'}
                </Badge>
              </div>
              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs font-medium text-muted-foreground">
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Calendar className="size-3.5 text-primary" aria-hidden="true" />
                  {formatDisplayDate(trip.date)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Users className="size-3.5 text-primary" aria-hidden="true" />
                  {pluralizeParticipants(activeParticipants.length)}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-0.5 sm:items-end sm:text-right">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Всего потрачено
              </p>
              <p className="text-3xl font-extrabold tracking-tight text-foreground tabular-nums">
                {formattedTotal}
              </p>
            </div>
          </div>
        </CardHeader>

        <Separator className="bg-border/70" />

        <CardContent className="flex flex-col gap-2 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:py-3.5">
          <div className="flex items-center gap-2 sm:w-auto">
            <button
              type="button"
              onClick={() => void handleCopyCode()}
              aria-label={`Скопировать код ${trip.joinCode}`}
              title="Нажмите, чтобы скопировать код"
              className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-accent-foreground/20 bg-accent px-3 py-1 font-mono text-xs font-semibold text-accent-foreground tabular-nums transition-colors hover:bg-accent/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-[36px]"
            >
              <Copy className="size-3.5" aria-hidden="true" />
              <span>Код: {trip.joinCode}</span>
            </button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleCopyLink()}
              className="flex-1 rounded-full bg-surface-1/80 px-3 whitespace-nowrap sm:flex-none"
            >
              <Copy data-icon="inline-start" aria-hidden="true" />
              <span>Скопировать ссылку</span>
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:w-auto">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleExportTrip()}
              className="flex-auto gap-1.5 rounded-full bg-surface-1/80 px-2.5 whitespace-nowrap sm:flex-none sm:gap-2 sm:px-3"
            >
              <Download data-icon="inline-start" aria-hidden="true" />
              <span>Экспорт JSON</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleToggleTripStatus()}
              className="flex-auto gap-1.5 rounded-full bg-surface-1/80 px-2.5 whitespace-nowrap sm:flex-none sm:gap-2 sm:px-3"
            >
              {isCompleted ? (
                <>
                  <RotateCcw data-icon="inline-start" aria-hidden="true" />
                  <span>Вернуть в активные</span>
                </>
              ) : (
                <>
                  <CheckCircle2
                    className="text-primary"
                    data-icon="inline-start"
                    aria-hidden="true"
                  />
                  <span>Завершить вылазку</span>
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {isDesktop ? (
        <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
          <div className="flex flex-col gap-6 lg:col-span-7">
            <section className="flex flex-col gap-3">
              <div className="flex min-h-[36px] items-center justify-between gap-3">
                <h2 className="text-sm font-bold tracking-wide text-muted-foreground uppercase">
                  Траты ({activeExpenses.length})
                </h2>
                <Button type="button" size="sm" onClick={openCreateExpense}>
                  <Plus data-icon="inline-start" aria-hidden="true" />
                  <span>Добавить трату</span>
                </Button>
              </div>
              <ExpenseList
                expenses={activeExpenses}
                participants={activeParticipants}
                currency={trip.currency}
                onSelectExpense={openEditExpense}
                onAddExpenseClick={openCreateExpense}
              />
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="text-sm font-bold tracking-wide text-muted-foreground uppercase">
                Участники
              </h2>
              <ParticipantsPanel
                participants={activeParticipants}
                expenses={activeExpenses}
                currency={trip.currency}
                joinCode={trip.joinCode}
                friendSuggestions={friendSuggestions}
                onAddParticipant={addParticipant}
                onRemoveParticipant={removeParticipant}
                onUpdateParticipantExpenses={updateParticipantExpenses}
              />
            </section>
          </div>

          <section className="flex flex-col gap-3 lg:col-span-5">
            <div className="flex min-h-[36px] items-center">
              <h2 className="text-sm font-bold tracking-wide text-muted-foreground uppercase">
                Расчёт
              </h2>
            </div>
            {settlementSection}
          </section>
        </div>
      ) : (
        <>
          <Tabs
            value={activeTab}
            onValueChange={setActiveTab}
            indicatorLayoutId="trip-detail-tabs"
            className="w-full"
          >
            <TabsList>
              <TabsTrigger value="expenses">
                <Receipt aria-hidden="true" />
                <span>Траты</span>
              </TabsTrigger>
              <TabsTrigger value="settlement">
                <Calculator aria-hidden="true" />
                <span>Расчёт</span>
              </TabsTrigger>
              <TabsTrigger value="participants">
                <Users aria-hidden="true" />
                <span>Участники</span>
              </TabsTrigger>
            </TabsList>

            <TabsContent value="expenses">
              <m.div key="tab-expenses" {...tabPanelAnimation}>
                <ExpenseList
                  expenses={activeExpenses}
                  participants={activeParticipants}
                  currency={trip.currency}
                  onSelectExpense={openEditExpense}
                  onAddExpenseClick={openCreateExpense}
                />
              </m.div>
            </TabsContent>

            <TabsContent value="settlement">
              <m.div key="tab-settlement" {...tabPanelAnimation}>
                {settlementSection}
              </m.div>
            </TabsContent>

            <TabsContent value="participants">
              <m.div key="tab-participants" {...tabPanelAnimation}>
                <ParticipantsPanel
                  participants={activeParticipants}
                  expenses={activeExpenses}
                  currency={trip.currency}
                  joinCode={trip.joinCode}
                  friendSuggestions={friendSuggestions}
                  onAddParticipant={addParticipant}
                  onRemoveParticipant={removeParticipant}
                  onUpdateParticipantExpenses={updateParticipantExpenses}
                />
              </m.div>
            </TabsContent>
          </Tabs>

          <FloatingActionButton
            onClick={openCreateExpense}
            onPointerDown={() => {
              void LazyExpenseSheet.preload();
            }}
          >
            <Plus aria-hidden="true" />
            <span>Добавить трату</span>
          </FloatingActionButton>
        </>
      )}

      <div className="flex justify-center border-t border-border/60 pt-3 lg:justify-start">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setIsDeleteDialogOpen(true)}
          aria-label="Удалить вылазку"
          className="min-h-[36px] gap-1.5 rounded-full px-3 text-xs text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
        >
          <Trash2 className="size-3.5" data-icon="inline-start" aria-hidden="true" />
          <span>Удалить вылазку</span>
        </Button>
      </div>

      {shouldMountExpenseSheet ? (
        <Suspense fallback={null}>
          <LazyExpenseSheet
            isOpen={isExpenseSheetOpen}
            onClose={handleCloseExpenseSheet}
            currency={trip.currency}
            participants={activeParticipants}
            expense={editingExpense}
            onSave={handleSaveExpense}
            onDelete={editingExpense ? handleDeleteExpense : undefined}
          />
        </Suspense>
      ) : null}

      <DeleteTripDialog
        trip={isDeleteDialogOpen ? trip : null}
        onOpenChange={setIsDeleteDialogOpen}
        onConfirm={handleDeleteTrip}
      />
    </div>
  );
}
