import { useState } from 'react';
import { ArrowLeft, Users } from 'lucide-react';
import { BottomSheet } from './components/BottomSheet';
import { Header } from './components/Header';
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
    <div className="min-h-dvh bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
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
        {isTripOpen && activeBundle ? (
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold tracking-wide text-teal-700 uppercase dark:text-teal-400">
                  Вылазка открыта
                </p>
                <h2 className="mt-0.5 text-xl font-bold text-slate-900 dark:text-slate-50">
                  {activeBundle.trip.title}
                </h2>
              </div>
              <span className="rounded-lg bg-amber-50 px-2.5 py-1 font-mono text-xs font-semibold text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                Код: {activeBundle.trip.joinCode}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
              <Users className="h-4 w-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
              <span>
                Участники:{' '}
                {activeBundle.participants.map((p) => p.name).join(', ') || 'пока не добавлены'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void selectTrip(null)}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Ко всем поездкам</span>
            </button>
          </section>
        ) : (
          <TripsPage />
        )}
      </main>

      <BottomSheet
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        title="Настройки"
        description="Тема оформления и формат расчётов"
      >
        <div className="space-y-4">
          <div>
            <p className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-200">
              Тема оформления
            </p>
            <div className="grid grid-cols-3 gap-2">
              {THEME_OPTIONS.map((option) => {
                const isSelected = settings.theme === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => void updateSettings({ theme: option.value })}
                    aria-pressed={isSelected}
                    className={`min-h-[44px] cursor-pointer rounded-xl border px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                      isSelected
                        ? 'border-teal-700 bg-teal-700 text-white dark:border-teal-500 dark:bg-teal-600'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-700 dark:bg-slate-800">
            <span className="text-sm font-medium text-slate-800 dark:text-slate-100">
              Округлять переводы до целых
            </span>
            <input
              type="checkbox"
              checked={settings.roundSettlements}
              onChange={(e) => void updateSettings({ roundSettlements: e.target.checked })}
              className="h-5 w-5 cursor-pointer accent-teal-700"
            />
          </label>
        </div>
      </BottomSheet>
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
