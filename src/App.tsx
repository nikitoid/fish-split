import { useEffect, useState } from 'react';
import { domAnimation, LazyMotion, MotionConfig } from 'motion/react';
import { toast } from 'sonner';
import { Toaster } from '@/components/ui/sonner';
import { Header } from './components/Header';
import { JoinTripSheet } from './components/JoinTripSheet';
import { ScreenTransition } from './components/motion/MotionPrimitives';
import { PwaUpdateBanner } from './components/PwaUpdateBanner';
import { SettingsModal } from './components/SettingsModal';
import { TripDetailPage } from './pages/TripDetailPage';
import { TripsPage } from './pages/TripsPage';
import { AppProvider, useApp } from './store/AppContext';

function AppShell() {
  const {
    trips,
    activeTripId,
    activeBundle,
    settings,
    syncStatus,
    pendingCount,
    authUser,
    isOnline,
    isFirebaseEnabled,
    selectTrip,
    syncNow,
    joinTrip,
    exportAllData,
    importBackupJson,
    updateSettings,
    signInGoogle,
    signOut,
  } = useApp();

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isJoinOpen, setIsJoinOpen] = useState(false);
  const [pendingJoinCode, setPendingJoinCode] = useState('');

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

  const handleSignInGoogle = async () => {
    try {
      await signInGoogle();
      toast.success('Google-аккаунт подключён');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Не удалось войти через Google');
      throw error;
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut();
      toast.success('Вы вышли из Google-аккаунта');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Не удалось выйти из аккаунта');
      throw error;
    }
  };

  return (
    <>
      <div vaul-drawer-wrapper="" className="min-h-dvh bg-background text-foreground">
        <Header
          title={isTripOpen && activeBundle ? activeBundle.trip.title : 'Fish&Split'}
          showBack={isTripOpen}
          onBack={() => void selectTrip(null)}
          syncStatus={syncStatus}
          pendingCount={pendingCount}
          onSyncClick={() => void syncNow()}
          onOpenSettings={() => setIsSettingsOpen(true)}
        />

        <div className="mx-auto max-w-5xl px-3 sm:px-4">
          <PwaUpdateBanner className="mt-3" />
        </div>

        <main className="mx-auto max-w-5xl overflow-x-clip px-3 py-5 pb-[calc(2rem+env(safe-area-inset-bottom))] sm:px-4">
          <ScreenTransition
            screenKey={isTripOpen && activeBundle ? `trip-${activeBundle.trip.id}` : 'trips'}
            direction={isTripOpen ? 1 : -1}
          >
            {isTripOpen && activeBundle ? <TripDetailPage /> : <TripsPage />}
          </ScreenTransition>
        </main>
      </div>

      <JoinTripSheet
        isOpen={isJoinOpen}
        onClose={() => {
          setIsJoinOpen(false);
          setPendingJoinCode('');
        }}
        isFirebaseEnabled={isFirebaseEnabled}
        initialCode={pendingJoinCode}
        onJoinTrip={joinTrip}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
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
