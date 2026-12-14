import { Suspense, useCallback, useEffect, useState } from 'react';
import { domAnimation, LazyMotion, MotionConfig } from 'motion/react';
import { toast } from 'sonner';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster } from '@/components/ui/sonner';
import { lazyWithPreload, scheduleIdlePreload } from '@/lib/lazyPreload';
import { Header } from './components/Header';
import { ScreenTransition } from './components/motion/MotionPrimitives';
import { PwaUpdateBanner } from './components/PwaUpdateBanner';
import { TripsPage } from './pages/TripsPage';
import {
  AppProvider,
  useAppActions,
  useAppData,
  useSyncState,
} from './store/AppContext';

const LazyTripDetailPage = lazyWithPreload(() =>
  import('./pages/TripDetailPage').then((m) => ({ default: m.TripDetailPage })),
);
const LazySettingsModal = lazyWithPreload(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal })),
);
const LazyJoinTripSheet = lazyWithPreload(() =>
  import('./components/JoinTripSheet').then((m) => ({ default: m.JoinTripSheet })),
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

function TripDetailSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Загрузка поездки">
      <Card className="flex flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-6 w-2/3" />
            <Skeleton className="h-4 w-40" />
          </div>
          <Skeleton className="h-8 w-28" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-8 w-24 rounded-full" />
          <Skeleton className="h-8 w-36 rounded-full" />
        </div>
      </Card>
      <Card className="flex flex-col gap-3 p-4">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-16 w-full rounded-xl" />
      </Card>
    </div>
  );
}

function ConnectedHeader({
  title,
  showBack,
  onBack,
  onOpenSettings,
  onPreloadSettings,
}: {
  title: string;
  showBack: boolean;
  onBack: () => void;
  onOpenSettings: () => void;
  onPreloadSettings: () => void;
}) {
  const { syncStatus, pendingCount } = useSyncState();
  const { syncNow } = useAppActions();

  return (
    <Header
      title={title}
      showBack={showBack}
      onBack={onBack}
      syncStatus={syncStatus}
      pendingCount={pendingCount}
      onSyncClick={() => void syncNow()}
      onOpenSettings={onOpenSettings}
      onPreloadSettings={onPreloadSettings}
    />
  );
}

function ConnectedJoinTripSheet({
  isOpen,
  onClose,
  initialCode,
}: {
  isOpen: boolean;
  onClose: () => void;
  initialCode: string;
}) {
  const { isFirebaseEnabled } = useSyncState();
  const { joinTrip } = useAppActions();

  return (
    <Suspense fallback={null}>
      <LazyJoinTripSheet
        isOpen={isOpen}
        onClose={onClose}
        isFirebaseEnabled={isFirebaseEnabled}
        initialCode={initialCode}
        onJoinTrip={joinTrip}
      />
    </Suspense>
  );
}

function ConnectedSettingsModal({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const { settings, trips } = useAppData();
  const { isFirebaseEnabled, authUser, isOnline, syncStatus } = useSyncState();
  const {
    updateSettings,
    exportAllData,
    importBackupJson,
    signInGoogle,
    signOut,
  } = useAppActions();

  const handleSignInGoogle = useCallback(async () => {
    try {
      await signInGoogle();
      toast.success('Google-аккаунт подключён');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Не удалось войти через Google');
      throw error;
    }
  }, [signInGoogle]);

  const handleSignOut = useCallback(async () => {
    try {
      await signOut();
      toast.success('Вы вышли из Google-аккаунта');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Не удалось выйти из аккаунта');
      throw error;
    }
  }, [signOut]);

  return (
    <Suspense fallback={null}>
      <LazySettingsModal
        isOpen={isOpen}
        onClose={onClose}
        settings={settings}
        onUpdateSettings={updateSettings}
        isFirebaseEnabled={isFirebaseEnabled}
        authUser={authUser}
        isOnline={isOnline}
        syncStatus={syncStatus}
        onSignInGoogle={handleSignInGoogle}
        onSignOut={handleSignOut}
        tripsCount={trips.length}
        onExportAll={exportAllData}
        onImportBackup={importBackupJson}
      />
    </Suspense>
  );
}

function AppShell() {
  const { activeTripId, activeBundle, settings } = useAppData();
  const { selectTrip } = useAppActions();

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isJoinOpen, setIsJoinOpen] = useState(false);
  const [pendingJoinCode, setPendingJoinCode] = useState('');

  const shouldMountJoin = useMountedOnce(isJoinOpen);
  const shouldMountSettings = useMountedOnce(isSettingsOpen);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    const url = new URL(window.location.href);
    const rawJoin = url.searchParams.get('join');
    if (!rawJoin) {
      return;
    }

    const normalized = rawJoin.trim().toUpperCase().replace(/\s+/g, '');
    url.searchParams.delete('join');
    const nextUrl = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState(null, '', nextUrl);

    if (normalized) {
      setPendingJoinCode(normalized);
      setIsJoinOpen(true);
    }
  }, []);

  const isTripOpen = Boolean(activeTripId && activeBundle);

  const handleBack = useCallback(() => {
    void selectTrip(null);
  }, [selectTrip]);

  const handleOpenSettings = useCallback(() => {
    setIsSettingsOpen(true);
  }, []);

  const handlePreloadSettings = useCallback(() => {
    void LazySettingsModal.preload();
  }, []);

  useEffect(
    () =>
      scheduleIdlePreload([
        () => LazySettingsModal.preload(),
        () => LazyTripDetailPage.preload(),
      ]),
    [],
  );

  const handleCloseSettings = useCallback(() => {
    setIsSettingsOpen(false);
  }, []);

  const handleCloseJoin = useCallback(() => {
    setIsJoinOpen(false);
    setPendingJoinCode('');
  }, []);

  return (
    <>
      <div vaul-drawer-wrapper="" className="min-h-dvh bg-background text-foreground">
        <ConnectedHeader
          title={isTripOpen && activeBundle ? activeBundle.trip.title : 'Fish&Split'}
          showBack={isTripOpen}
          onBack={handleBack}
          onOpenSettings={handleOpenSettings}
          onPreloadSettings={handlePreloadSettings}
        />

        <div className="mx-auto max-w-5xl px-3 sm:px-4">
          <PwaUpdateBanner className="mt-3" />
        </div>

        <main className="mx-auto max-w-5xl overflow-x-clip px-3 py-5 pb-[calc(2rem+env(safe-area-inset-bottom))] sm:px-4">
          <ScreenTransition
            screenKey={isTripOpen && activeBundle ? `trip-${activeBundle.trip.id}` : 'trips'}
            direction={isTripOpen ? 1 : -1}
          >
            {isTripOpen && activeBundle ? (
              <Suspense fallback={<TripDetailSkeleton />}>
                <LazyTripDetailPage />
              </Suspense>
            ) : (
              <TripsPage />
            )}
          </ScreenTransition>
        </main>
      </div>

      {shouldMountJoin ? (
        <ConnectedJoinTripSheet
          isOpen={isJoinOpen}
          onClose={handleCloseJoin}
          initialCode={pendingJoinCode}
        />
      ) : null}

      {shouldMountSettings ? (
        <ConnectedSettingsModal
          isOpen={isSettingsOpen}
          onClose={handleCloseSettings}
        />
      ) : null}

      <Toaster theme={settings.theme} />
    </>
  );
}

export function App() {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">
        <AppProvider>
          <AppShell />
        </AppProvider>
      </MotionConfig>
    </LazyMotion>
  );
}

export default App;
