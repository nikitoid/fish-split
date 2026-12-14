import { Suspense, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  Compass,
  Copy,
  Link2,
  Plus,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  Avatar,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
} from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { copyTripJoinCode } from '@/lib/clipboard';
import { lazyWithPreload, scheduleIdlePreload } from '@/lib/lazyPreload';
import {
  AnimatedCollapse,
  AnimatedList,
  AnimatedListItem,
  FloatingActionButton,
} from '../components/motion/MotionPrimitives';
import { formatCents } from '../domain/currency';
import { useAppActions, useAppData, useSyncState } from '../store/AppContext';
import type { Trip } from '../types';

const LazyCreateTripSheet = lazyWithPreload(() =>
  import('../components/CreateTripSheet').then((m) => ({ default: m.CreateTripSheet })),
);
const LazyJoinTripSheet = lazyWithPreload(() =>
  import('../components/JoinTripSheet').then((m) => ({ default: m.JoinTripSheet })),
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

function TripsJoinSheet({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { isFirebaseEnabled } = useSyncState();
  const { joinTrip } = useAppActions();

  return (
    <Suspense fallback={null}>
      <LazyJoinTripSheet
        isOpen={isOpen}
        onClose={onClose}
        isFirebaseEnabled={isFirebaseEnabled}
        onJoinTrip={joinTrip}
      />
    </Suspense>
  );
}

const MAX_VISIBLE_AVATARS = 4;
const MAX_ANIMATED_ITEMS = 8;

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

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return '?';
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

/** Main trips list page with active/completed sections, tonal cards, and floating create action. */
export function TripsPage() {
  const { trips, tripSummaries, settings, friendSuggestions, isLoading } = useAppData();
  const { selectTrip, createTrip } = useAppActions();

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isJoinOpen, setIsJoinOpen] = useState(false);
  const [showCompleted, setShowCompleted] = useState(true);

  const shouldMountCreate = useMountedOnce(isCreateOpen);
  const shouldMountJoin = useMountedOnce(isJoinOpen);

  useEffect(
    () =>
      scheduleIdlePreload([
        () => LazyCreateTripSheet.preload(),
        () => LazyJoinTripSheet.preload(),
      ]),
    [],
  );

  const activeTrips = useMemo(
    () => trips.filter((trip) => trip.status === 'active'),
    [trips],
  );
  const completedTrips = useMemo(
    () => trips.filter((trip) => trip.status === 'completed'),
    [trips],
  );

  const handleCopyCode = async (joinCode: string) => {
    try {
      await copyTripJoinCode(joinCode);
    } catch {
      toast.error('Не удалось скопировать код');
    }
  };

  const renderTripCard = (trip: Trip, index: number) => {
    const summary = tripSummaries[trip.id] ?? {
      totalCents: 0,
      participantCount: 0,
      participantNames: [],
    };
    const formattedTotal = formatCents(summary.totalCents, trip.currency, {
      roundToWhole: settings.roundSettlements,
    });
    const isCompleted = trip.status === 'completed';
    const visibleNames = summary.participantNames.slice(0, MAX_VISIBLE_AVATARS);
    const extraCount = Math.max(0, summary.participantNames.length - MAX_VISIBLE_AVATARS);

    const cardContent = (
      <Card
        interactive
        className="flex min-h-[44px] flex-col gap-3.5 bg-surface-1 p-4 shadow-elevation-1 hover:border-primary/40"
      >
        <button
          type="button"
          onClick={() => void selectTrip(trip.id)}
          className="group flex w-full cursor-pointer flex-col gap-3.5 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface-1"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <h3 className="truncate text-base font-bold text-foreground transition-colors group-hover:text-primary">
                {trip.title}
              </h3>
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
                <Calendar className="size-3.5 text-primary" aria-hidden="true" />
                {formatDisplayDate(trip.date)}
              </span>
            </div>

            <Badge variant={isCompleted ? 'secondary' : 'teal'} className="shrink-0 py-1">
              {isCompleted ? 'Завершена' : 'Активная'}
            </Badge>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-xl font-extrabold tracking-tight text-foreground tabular-nums">
              {formattedTotal}
            </span>

            {visibleNames.length > 0 ? (
              <AvatarGroup
                aria-label="Участники поездки"
                className="*:data-[slot=avatar]:ring-surface-1"
              >
                {visibleNames.map((name, avatarIndex) => (
                  <Avatar key={`${trip.id}-${name}-${avatarIndex}`} size="sm" title={name}>
                    <AvatarFallback className="bg-primary/12 text-[10px] leading-none font-bold text-primary">
                      {getInitials(name)}
                    </AvatarFallback>
                  </Avatar>
                ))}
                {extraCount > 0 ? (
                  <AvatarGroupCount className="size-8 text-[10px] font-bold ring-surface-1">
                    +{extraCount}
                  </AvatarGroupCount>
                ) : null}
              </AvatarGroup>
            ) : null}
          </div>
        </button>

        <Separator className="bg-border/70" />

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => void handleCopyCode(trip.joinCode)}
            aria-label={`Скопировать код ${trip.joinCode}`}
            title="Нажмите, чтобы скопировать код"
            className="inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 rounded-lg border border-accent-foreground/20 bg-accent px-2 py-0.5 font-mono text-xs font-semibold text-accent-foreground tabular-nums transition-colors hover:bg-accent/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Copy className="size-3" aria-hidden="true" />
            <span>Код: {trip.joinCode}</span>
          </button>

          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Users className="size-3.5 text-primary" aria-hidden="true" />
            {pluralizeParticipants(summary.participantCount)}
          </span>
        </div>
      </Card>
    );

    if (index < MAX_ANIMATED_ITEMS) {
      return (
        <AnimatedListItem key={trip.id} className="list-card-optimize">
          {cardContent}
        </AnimatedListItem>
      );
    }

    return (
      <div key={trip.id} className="list-card-optimize">
        {cardContent}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-5 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="text-base font-bold tracking-tight text-foreground">Мои вылазки</p>
          <p className="text-xs text-muted-foreground">
            {isLoading
              ? 'Загружаем список поездок...'
              : trips.length === 0
                ? 'Учёт общих трат на природе'
                : `Всего поездок: ${trips.length}`}
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setIsJoinOpen(true)}
          onPointerDown={() => {
            void LazyJoinTripSheet.preload();
          }}
          className="shrink-0"
        >
          <Link2 className="text-accent-foreground" data-icon="inline-start" aria-hidden="true" />
          <span>Присоединиться по коду</span>
        </Button>
      </div>

      {isLoading ? (
        <div
          className="grid grid-cols-1 gap-3 md:grid-cols-2"
          aria-busy="true"
          aria-label="Загрузка поездок"
        >
          {[0, 1].map((item) => (
            <Card key={item} className="flex flex-col gap-3.5 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-1 flex-col gap-2">
                  <Skeleton className="h-5 w-2/3" />
                  <Skeleton className="h-3.5 w-28" />
                </div>
                <Skeleton className="h-6 w-20 rounded-full" />
              </div>
              <div className="flex items-center justify-between gap-3">
                <Skeleton className="h-7 w-28" />
                <div className="flex items-center gap-1">
                  <Skeleton className="size-8 rounded-full" />
                  <Skeleton className="size-8 rounded-full" />
                </div>
              </div>
              <Separator className="bg-border/70" />
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-5 w-24 rounded-lg" />
                <Skeleton className="h-4 w-24" />
              </div>
            </Card>
          ))}
        </div>
      ) : trips.length === 0 ? (
        <Card className="flex flex-col items-center border-dashed bg-surface-1 px-5 py-10 text-center shadow-elevation-1">
          <div className="mb-3 inline-flex size-14 items-center justify-center rounded-2xl bg-primary/12 text-primary">
            <Compass className="size-7" aria-hidden="true" />
          </div>
          <h2 className="text-lg font-bold text-foreground">Пока нет вылазок</h2>
          <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">
            Создайте поездку, добавьте друзей и фиксируйте общие траты на снасти, бензин и шашлык — даже без интернета.
          </p>
          <Button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            onPointerDown={() => {
              void LazyCreateTripSheet.preload();
            }}
            className="mt-5 px-5"
          >
            <Plus data-icon="inline-start" aria-hidden="true" />
            <span>Создать первую рыбалку</span>
          </Button>
        </Card>
      ) : (
        <div className="flex flex-col gap-6">
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold tracking-wider text-muted-foreground uppercase">
                Активные поездки ({activeTrips.length})
              </h2>
            </div>

            {activeTrips.length === 0 ? (
              <Card className="px-4 py-4 text-sm text-muted-foreground">
                Сейчас нет активных вылазок — создайте новую или откройте историю ниже.
              </Card>
            ) : (
              <AnimatedList className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {activeTrips.map(renderTripCard)}
              </AnimatedList>
            )}
          </section>

          {completedTrips.length > 0 ? (
            <section className="flex flex-col gap-3">
              <Button
                type="button"
                variant="ghost"
                aria-expanded={showCompleted}
                onClick={() => setShowCompleted((prev) => !prev)}
                className="w-full justify-between px-2 text-xs font-bold tracking-wider text-muted-foreground uppercase hover:text-foreground"
              >
                <span>Завершённые поездки ({completedTrips.length})</span>
                <ChevronDown
                  className={cn(
                    'size-4 transition-transform duration-200',
                    showCompleted ? 'rotate-0' : '-rotate-90',
                  )}
                  aria-hidden="true"
                />
              </Button>

              <AnimatedCollapse isOpen={showCompleted}>
                <AnimatedList className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {completedTrips.map(renderTripCard)}
                </AnimatedList>
              </AnimatedCollapse>
            </section>
          ) : null}
        </div>
      )}

      <FloatingActionButton
        onClick={() => setIsCreateOpen(true)}
        onPointerDown={() => {
          void LazyCreateTripSheet.preload();
        }}
      >
        <Plus aria-hidden="true" />
        <span>Новая вылазка</span>
      </FloatingActionButton>

      {shouldMountCreate ? (
        <Suspense fallback={null}>
          <LazyCreateTripSheet
            isOpen={isCreateOpen}
            onClose={() => setIsCreateOpen(false)}
            friendSuggestions={friendSuggestions}
            onCreateTrip={createTrip}
          />
        </Suspense>
      ) : null}

      {shouldMountJoin ? (
        <TripsJoinSheet isOpen={isJoinOpen} onClose={() => setIsJoinOpen(false)} />
      ) : null}
    </div>
  );
}
