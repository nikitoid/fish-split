import { useState } from 'react';
import { toast } from 'sonner';
import { Toaster } from '@/components/ui/sonner';
import { Header } from './components/Header';
import { SettingsModal } from './components/SettingsModal';
import { TripDetailPage } from './pages/TripDetailPage';
import { TripsPage } from './pages/TripsPage';
import { AppProvider, useApp } from './store/AppContext';

function AppShell() {
  const {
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
    updateSettings,
    signInGoogle,
    signOut,
  } = useApp();

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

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
    <div className="min-h-dvh bg-background text-foreground">
      <Header
        title={isTripOpen && activeBundle ? activeBundle.trip.title : 'Fish&Split'}
        showBack={isTripOpen}
        onBack={() => void selectTrip(null)}
        syncStatus={syncStatus}
        pendingCount={pendingCount}
        onSyncClick={() => void syncNow()}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      <main className="mx-auto max-w-5xl px-3 py-5 pb-[calc(2rem+env(safe-area-inset-bottom))] sm:px-4">
        {isTripOpen && activeBundle ? <TripDetailPage /> : <TripsPage />}
      </main>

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
      />

      <Toaster theme={settings.theme} />
    </div>
  );
}

export function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}

export default App;
