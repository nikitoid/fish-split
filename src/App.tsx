import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Toaster } from '@/components/ui/sonner';
import { Switch } from '@/components/ui/switch';
import { BottomSheet } from './components/BottomSheet';
import { Header } from './components/Header';
import { TripDetailPage } from './pages/TripDetailPage';
import { TripsPage } from './pages/TripsPage';
import { AppProvider, useApp } from './store/AppContext';
import type { ThemeMode } from './types';

const THEME_OPTIONS: Array<{ value: ThemeMode; label: string }> = [
  { value: 'system', label: 'Системная' },
  { value: 'light', label: 'Светлая' },
  { value: 'dark', label: 'Тёмная' },
];

function AppShell() {
  const {
    activeTripId,
    activeBundle,
    settings,
    syncStatus,
    pendingCount,
    selectTrip,
    syncNow,
    updateSettings,
  } = useApp();

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const isTripOpen = Boolean(activeTripId && activeBundle);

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

      <BottomSheet
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        title="Настройки"
        description="Тема оформления и формат расчётов"
      >
        <div className="space-y-4">
          <div>
            <p className="mb-2 text-sm font-medium text-foreground">
              Тема оформления
            </p>
            <div className="grid grid-cols-3 gap-2">
              {THEME_OPTIONS.map((option) => {
                const isSelected = settings.theme === option.value;
                return (
                  <Button
                    key={option.value}
                    type="button"
                    variant={isSelected ? 'default' : 'outline'}
                    onClick={() => void updateSettings({ theme: option.value })}
                    aria-pressed={isSelected}
                  >
                    {option.label}
                  </Button>
                );
              })}
            </div>
          </div>

          <div className="flex min-h-[44px] items-center justify-between gap-3 rounded-xl border border-border bg-muted/60 px-3.5 py-2.5">
            <Label htmlFor="round-settlements-switch" className="cursor-pointer">
              Округлять переводы до целых
            </Label>
            <Switch
              id="round-settlements-switch"
              checked={settings.roundSettlements}
              onCheckedChange={(checked) => void updateSettings({ roundSettlements: checked })}
            />
          </div>
        </div>
      </BottomSheet>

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
