import { useMemo, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  Compass,
  Link2,
  Plus,
  Users,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CreateTripSheet } from '../components/CreateTripSheet';
import { JoinTripSheet } from '../components/JoinTripSheet';
import { formatCents } from '../domain/currency';
import { useApp } from '../store/AppContext';
import type { Trip } from '../types';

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

/** Main trips list page with active/completed sections and create/join actions. */
export function TripsPage() {
  const {
    trips,
    tripSummaries,
    settings,
    friendSuggestions,
    isLoading,
    isFirebaseEnabled,
    selectTrip,
    createTrip,
    joinTrip,
  } = useApp();

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isJoinOpen, setIsJoinOpen] = useState(false);
  const [showCompleted, setShowCompleted] = useState(true);

  const activeTrips = useMemo(
    () => trips.filter((trip) => trip.status === 'active'),
    [trips],
  );
  const completedTrips = useMemo(
    () => trips.filter((trip) => trip.status === 'completed'),
    [trips],
  );

  const renderTripCard = (trip: Trip) => {
    const summary = tripSummaries[trip.id] ?? { totalCents: 0, participantCount: 0 };
    const formattedTotal = formatCents(summary.totalCents, trip.currency, {
      roundToWhole: settings.roundSettlements,
    });
    const isCompleted = trip.status === 'completed';

    return (
      <button
        key={trip.id}
        type="button"
        onClick={() => void selectTrip(trip.id)}
        className="group flex min-h-[44px] w-full cursor-pointer flex-col gap-3 rounded-2xl border border-border bg-card p-4 text-left text-card-foreground transition-colors duration-150 hover:border-teal-500 hover:bg-teal-50/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:border-teal-500 dark:hover:bg-slate-800/80"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-base font-bold text-foreground group-hover:text-teal-800 dark:group-hover:text-teal-300">
              {trip.title}
            </h3>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Calendar className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                {formatDisplayDate(trip.date)}
              </span>
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                {pluralizeParticipants(summary.participantCount)}
              </span>
            </div>
          </div>

          <Badge variant={isCompleted ? 'secondary' : 'teal'} className="shrink-0 py-1">
            {isCompleted ? 'Завершена' : 'Активная'}
          </Badge>
        </div>

        <div className="flex items-center justify-between border-t border-border/70 pt-2.5">
          <Badge variant="amber" className="rounded-lg px-2 font-mono">
            Код: {trip.joinCode}
          </Badge>
          <span className="text-base font-bold tabular-nums text-foreground">
            {formattedTotal}
          </span>
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <Button
          type="button"
          onClick={() => setIsCreateOpen(true)}
          className="flex-1 py-3"
        >
          <Plus className="h-5 w-5" aria-hidden="true" />
          <span>Новая вылазка</span>
        </Button>

        <Button
          type="button"
          variant="outline"
          onClick={() => setIsJoinOpen(true)}
          className="flex-1 py-3 hover:border-amber-400 hover:bg-amber-50/60 dark:hover:border-amber-500"
        >
          <Link2 className="h-5 w-5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <span>Присоединиться по коду</span>
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-3" aria-busy="true" aria-label="Загрузка поездок">
          <div className="h-24 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/70" />
          <div className="h-24 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/70" />
        </div>
      ) : trips.length === 0 ? (
        <Card className="border-dashed px-5 py-10 text-center">
          <div className="mx-auto mb-3 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-700 dark:bg-teal-950/70 dark:text-teal-300">
            <Compass className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="text-lg font-bold text-foreground">
            Пока нет вылазок
          </h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-muted-foreground">
            Создайте поездку, добавьте друзей и фиксируйте общие траты на снасти, бензин и шашлык — даже без интернета.
          </p>
          <Button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="mt-5 px-5"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Создать первую рыбалку</span>
          </Button>
        </Card>
      ) : (
        <div className="space-y-6">
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold tracking-wide text-muted-foreground uppercase">
                Активные поездки ({activeTrips.length})
              </h2>
            </div>

            {activeTrips.length === 0 ? (
              <Card className="px-4 py-4 text-sm text-muted-foreground">
                Сейчас нет активных вылазок — создайте новую или откройте историю ниже.
              </Card>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {activeTrips.map(renderTripCard)}
              </div>
            )}
          </section>

          {completedTrips.length > 0 ? (
            <section className="space-y-3">
              <Button
                type="button"
                variant="ghost"
                aria-expanded={showCompleted}
                onClick={() => setShowCompleted((prev) => !prev)}
                className="w-full justify-between px-1 text-sm font-bold tracking-wide text-muted-foreground uppercase hover:text-foreground"
              >
                <span>Завершённые поездки ({completedTrips.length})</span>
                {showCompleted ? (
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                )}
              </Button>

              {showCompleted ? (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {completedTrips.map(renderTripCard)}
                </div>
              ) : null}
            </section>
          ) : null}
        </div>
      )}

      <CreateTripSheet
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        friendSuggestions={friendSuggestions}
        onCreateTrip={createTrip}
      />

      <JoinTripSheet
        isOpen={isJoinOpen}
        onClose={() => setIsJoinOpen(false)}
        isFirebaseEnabled={isFirebaseEnabled}
        onJoinTrip={joinTrip}
      />
    </div>
  );
}
