import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { resolveExpenseComment } from '../domain/categories';
import {
  computeParticipantExpenseUpdates,
  getSharedExpenseIds,
} from '../domain/participantExpenses';
import { makePaymentId } from '../domain/settlement';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  buildBackupFilename,
  createFullExport,
  createSingleTripExport,
  parseBackupJson,
  serializeBackup,
  type ImportBackupResult,
} from '../storage/backup';
import {
  getFriendSuggestions,
  mergeFriendSuggestions,
  recordFriends,
} from '../storage/friendsBook';
import {
  DEFAULT_APP_SETTINGS,
  getAllTripSummaries,
  getAppSettings,
  getTripBundle,
  getTrips,
  saveAppSettings,
  saveExpense,
  saveExpenses,
  saveParticipant,
  savePayment,
  saveTrip,
  saveTripBundle,
  softDeleteExpense,
  softDeleteParticipant,
  softDeleteTrip,
} from '../storage/localStore';
import { mergeTripBundles } from '../storage/merge';
import { enqueueOutbox, getOutboxCount, removeOutboxByTripId } from '../storage/outbox';
import {
  linkOrSignInWithGoogle,
  signOutUser,
  subscribeAuthState,
  type AuthUserInfo,
} from '../sync/authService';
import { isFirebaseConfigured } from '../sync/firebaseConfig';
import {
  computeSyncStatus,
  createSyncEngine,
  type JoinTripResult,
  type SyncEngine,
  type SyncResult,
} from '../sync/syncEngine';
import type {
  AppSettings,
  CurrencyCode,
  Expense,
  ExpenseCategoryId,
  FriendSuggestion,
  Participant,
  PaymentRecord,
  SyncStatus,
  Trip,
  TripBundle,
  TripCardSummary,
} from '../types';
import {
  applyTheme,
  readCachedTheme,
  subscribeToTheme,
  writeCachedTheme,
} from './theme';

export interface CreateTripInput {
  title: string;
  date?: string;
  currency?: CurrencyCode;
  participantNames: string[];
}

export interface AddExpenseInput {
  amountCents: number;
  payerId: string;
  participantIds: string[];
  category: ExpenseCategoryId;
  comment: string;
}

export interface UpdateExpenseInput {
  id: string;
  amountCents: number;
  payerId: string;
  participantIds: string[];
  category: ExpenseCategoryId;
  comment: string;
}

export interface TogglePaymentInput {
  fromId: string;
  toId: string;
  amountCents: number;
}

export interface AddParticipantOptions {
  includeInSharedExpenses?: boolean;
}

export type { TripCardSummary } from '../types';

export type TripSummary = TripCardSummary;

export interface SyncContextValue {
  syncStatus: SyncStatus;
  pendingCount: number;
  isOnline: boolean;
  authUser: AuthUserInfo | null;
  isFirebaseEnabled: boolean;
}

export interface AppDataContextValue {
  trips: Trip[];
  tripSummaries: Record<string, TripCardSummary>;
  activeTripId: string | null;
  activeBundle: TripBundle | null;
  settings: AppSettings;
  friendSuggestions: FriendSuggestion[];
  isLoading: boolean;
}

export interface AppActionsContextValue {
  createTrip: (input: CreateTripInput) => Promise<Trip>;
  updateTripStatus: (tripId: string, status: Trip['status']) => Promise<void>;
  deleteTrip: (tripId: string) => Promise<void>;
  selectTrip: (tripId: string | null) => Promise<void>;
  addParticipant: (name: string, options?: AddParticipantOptions) => Promise<Participant>;
  removeParticipant: (participantId: string) => Promise<void>;
  updateParticipantExpenses: (participantId: string, selectedExpenseIds: string[]) => Promise<number>;
  addExpense: (input: AddExpenseInput) => Promise<Expense>;
  updateExpense: (input: UpdateExpenseInput) => Promise<Expense>;
  deleteExpense: (expenseId: string) => Promise<void>;
  togglePaymentStatus: (input: TogglePaymentInput) => Promise<PaymentRecord>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  syncNow: () => Promise<SyncResult>;
  joinTrip: (code: string) => Promise<JoinTripResult>;
  exportTrip: (tripId: string) => Promise<{ filename: string; json: string }>;
  exportAllData: () => Promise<{ filename: string; json: string; tripCount: number }>;
  importBackupJson: (rawText: string) => Promise<ImportBackupResult>;
  signInGoogle: () => Promise<AuthUserInfo>;
  signOut: () => Promise<void>;
}

export interface AppContextValue
  extends AppDataContextValue,
    SyncContextValue,
    AppActionsContextValue {}

export interface AppProviderProps {
  children: ReactNode;
  syncEngine?: SyncEngine;
}

const JOIN_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function generateJoinCode(): string {
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    const index = Math.floor(Math.random() * JOIN_CODE_ALPHABET.length);
    code += JOIN_CODE_ALPHABET[index];
  }
  return code;
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function cleanName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

function deduplicateNames(names: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of names) {
    const cleaned = cleanName(raw);
    if (!cleaned) {
      continue;
    }
    const key = cleaned.toLocaleLowerCase('ru-RU');
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(cleaned);
  }

  return result;
}

function sortTrips(items: Trip[]): Trip[] {
  return [...items].sort((a, b) => {
    if (a.status !== b.status) {
      return a.status === 'active' ? -1 : 1;
    }
    const dateCmp = b.date.localeCompare(a.date);
    if (dateCmp !== 0) {
      return dateCmp;
    }
    if (b.updatedAt !== a.updatedAt) {
      return b.updatedAt - a.updatedAt;
    }
    return a.id.localeCompare(b.id);
  });
}

function sortExpenses(items: Expense[]): Expense[] {
  return [...items].sort((a, b) => {
    if (b.createdAt !== a.createdAt) {
      return b.createdAt - a.createdAt;
    }
    return a.id.localeCompare(b.id);
  });
}

function computeBundleSummary(bundle: TripBundle): TripCardSummary {
  const activeParticipants = bundle.participants.filter((p) => !p.deleted);
  return {
    participantCount: activeParticipants.length,
    participantNames: activeParticipants.map((p) => p.name),
    totalCents: bundle.expenses
      .filter((e) => !e.deleted)
      .reduce((sum, item) => sum + item.amountCents, 0),
  };
}

const SyncContext = createContext<SyncContextValue | null>(null);
const AppDataContext = createContext<AppDataContextValue | null>(null);
const AppActionsContext = createContext<AppActionsContextValue | null>(null);

/** Global Local-First store connecting domain logic, IndexedDB storage, theme, and Firebase sync. */
export function AppProvider({ children, syncEngine: providedSyncEngine }: AppProviderProps) {
  const isOnline = useOnlineStatus();
  const isFirebaseEnabled = isFirebaseConfigured();

  const [trips, setTrips] = useState<Trip[]>([]);
  const [tripSummaries, setTripSummaries] = useState<Record<string, TripCardSummary>>({});
  const [activeTripId, setActiveTripId] = useState<string | null>(null);
  const [activeBundle, setActiveBundle] = useState<TripBundle | null>(null);
  const [settings, setSettings] = useState<AppSettings>(() => ({
    ...DEFAULT_APP_SETTINGS,
    theme: readCachedTheme() ?? DEFAULT_APP_SETTINGS.theme,
  }));
  const [friendSuggestions, setFriendSuggestions] = useState<FriendSuggestion[]>([]);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() =>
    computeSyncStatus({
      configured: isFirebaseEnabled,
      online: isOnline,
      syncing: false,
      pendingCount: 0,
    }),
  );
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [authUser, setAuthUser] = useState<AuthUserInfo | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const tripsRef = useRef<Trip[]>(trips);
  const activeTripIdRef = useRef<string | null>(activeTripId);
  const activeBundleRef = useRef<TripBundle | null>(activeBundle);
  const settingsRef = useRef<AppSettings>(settings);
  const authUserRef = useRef<AuthUserInfo | null>(authUser);
  const isOnlineRef = useRef<boolean>(isOnline);

  tripsRef.current = trips;
  activeTripIdRef.current = activeTripId;
  activeBundleRef.current = activeBundle;
  settingsRef.current = settings;
  authUserRef.current = authUser;
  isOnlineRef.current = isOnline;

  const refreshFromLocalStore = useCallback(async (changedTripId?: string) => {
    const [loadedTrips, count] = await Promise.all([getTrips(), getOutboxCount()]);
    const loadedSummaries = await getAllTripSummaries(loadedTrips);
    tripsRef.current = loadedTrips;
    setTrips(loadedTrips);
    setTripSummaries(loadedSummaries);
    setPendingCount(count);

    const currentTripId = activeTripIdRef.current;
    if (currentTripId && (!changedTripId || changedTripId === currentTripId)) {
      const bundle = await getTripBundle(currentTripId);
      if (activeTripIdRef.current === currentTripId) {
        activeBundleRef.current = bundle;
        setActiveBundle(bundle);
      }
    }
  }, []);

  const syncEngine = useMemo<SyncEngine>(() => {
    if (providedSyncEngine) {
      return providedSyncEngine;
    }
    return createSyncEngine({
      isOnline: () => (typeof navigator !== 'undefined' ? navigator.onLine : true),
      onStatusChange: (status, count) => {
        setSyncStatus(status);
        setPendingCount(count);
      },
      onDataChanged: (tripId) => {
        void refreshFromLocalStore(tripId);
      },
    });
  }, [providedSyncEngine, refreshFromLocalStore]);

  const refreshOutboxState = useCallback(async () => {
    const count = await getOutboxCount();
    setPendingCount(count);
    const configured = isFirebaseConfigured();
    setSyncStatus(
      computeSyncStatus({
        configured,
        online: isOnlineRef.current,
        syncing: false,
        pendingCount: count,
      }),
    );

    if (configured && isOnlineRef.current) {
      void syncEngine.syncNow();
    }
  }, [syncEngine]);

  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      try {
        const [loadedTrips, loadedSettings, loadedFriends, count] = await Promise.all([
          getTrips(),
          getAppSettings(),
          getFriendSuggestions(),
          getOutboxCount(),
        ]);
        const loadedSummaries = await getAllTripSummaries(loadedTrips);

        if (cancelled) {
          return;
        }

        tripsRef.current = loadedTrips;
        settingsRef.current = loadedSettings;
        setTrips(loadedTrips);
        setTripSummaries(loadedSummaries);
        setSettings(loadedSettings);
        setFriendSuggestions(loadedFriends);
        setPendingCount(count);
        setSyncStatus(
          computeSyncStatus({
            configured: isFirebaseConfigured(),
            online: isOnlineRef.current,
            syncing: false,
            pendingCount: count,
          }),
        );
        applyTheme(loadedSettings.theme);
        writeCachedTheme(loadedSettings.theme);
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void hydrate();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return subscribeToTheme(settings.theme);
  }, [settings.theme]);

  useEffect(() => {
    if (!isFirebaseConfigured()) {
      authUserRef.current = null;
      setAuthUser(null);
      return undefined;
    }
    return subscribeAuthState((user) => {
      authUserRef.current = user;
      setAuthUser(user);
    });
  }, []);

  useEffect(() => {
    if (isLoading) {
      return;
    }
    const configured = isFirebaseConfigured();
    setSyncStatus((prev) =>
      computeSyncStatus({
        configured,
        online: isOnline,
        syncing: prev === 'syncing',
        pendingCount,
      }),
    );

    if (configured && isOnline) {
      void syncEngine.syncNow();
    }
  }, [isLoading, isOnline, pendingCount, syncEngine]);

  useEffect(() => {
    if (!isFirebaseConfigured() || !authUser) {
      return undefined;
    }
    return syncEngine.subscribeUserTripsList((mergedTrips) => {
      const sorted = sortTrips(mergedTrips.filter((t) => !t.deleted));
      tripsRef.current = sorted;
      setTrips(sorted);
      void getAllTripSummaries(sorted).then(setTripSummaries);
    });
  }, [authUser, syncEngine]);

  useEffect(() => {
    if (!isFirebaseConfigured() || !activeTripId) {
      return undefined;
    }
    return syncEngine.subscribeTrip(activeTripId, (mergedBundle) => {
      setTripSummaries((prev) => ({
        ...prev,
        [mergedBundle.trip.id]: computeBundleSummary(mergedBundle),
      }));
      if (activeTripIdRef.current === mergedBundle.trip.id) {
        activeBundleRef.current = mergedBundle;
        setActiveBundle(mergedBundle);
      }
    });
  }, [activeTripId, syncEngine]);

  useEffect(() => {
    return () => {
      syncEngine.stopAllSubscriptions();
    };
  }, [syncEngine]);

  const selectTrip = useCallback(async (tripId: string | null) => {
    activeTripIdRef.current = tripId;
    setActiveTripId(tripId);

    if (!tripId) {
      activeBundleRef.current = null;
      setActiveBundle(null);
      return;
    }

    const bundle = await getTripBundle(tripId);
    if (activeTripIdRef.current === tripId) {
      activeBundleRef.current = bundle;
      setActiveBundle(bundle);
    }
  }, []);

  const createTrip = useCallback(
    async (input: CreateTripInput): Promise<Trip> => {
      const title = cleanName(input.title);
      if (!title) {
        throw new Error('Введите название поездки');
      }

      const now = Date.now();
      const tripId = generateId();
      const uid = authUserRef.current?.uid;

      const trip: Trip = {
        id: tripId,
        title,
        date: input.date?.trim() || todayIsoDate(),
        currency: input.currency ?? 'RUB',
        status: 'active',
        joinCode: generateJoinCode(),
        ...(uid ? { ownerUid: uid, memberUids: [uid] } : {}),
        createdAt: now,
        updatedAt: now,
      };

      const uniqueNames = deduplicateNames(input.participantNames);
      const participants: Participant[] = uniqueNames.map((name, index) => ({
        id: generateId(),
        tripId,
        name,
        createdAt: now + index,
        updatedAt: now,
      }));

      const bundle: TripBundle = {
        trip,
        participants,
        expenses: [],
        payments: [],
      };

      const nextTrips = sortTrips([trip, ...tripsRef.current]);
      tripsRef.current = nextTrips;
      activeTripIdRef.current = tripId;
      activeBundleRef.current = bundle;

      setTrips(nextTrips);
      setTripSummaries((prev) => ({
        ...prev,
        [tripId]: computeBundleSummary(bundle),
      }));
      setActiveTripId(tripId);
      setActiveBundle(bundle);

      await saveTripBundle(bundle);
      await enqueueOutbox({
        tripId,
        entityType: 'trip',
        entityId: trip.id,
        action: 'upsert',
        payload: trip,
        createdAt: now,
      });

      for (let i = 0; i < participants.length; i += 1) {
        const participant = participants[i];
        await enqueueOutbox({
          tripId,
          entityType: 'participant',
          entityId: participant.id,
          action: 'upsert',
          payload: participant,
          createdAt: now + i + 1,
        });
      }

      if (uniqueNames.length > 0) {
        await recordFriends(uniqueNames, now);
        const suggestions = await getFriendSuggestions();
        setFriendSuggestions(suggestions);
      }

      await refreshOutboxState();
      return trip;
    },
    [refreshOutboxState],
  );

  const updateTripStatus = useCallback(
    async (tripId: string, status: Trip['status']): Promise<void> => {
      const existing =
        tripsRef.current.find((t) => t.id === tripId) ??
        (activeBundleRef.current?.trip.id === tripId ? activeBundleRef.current.trip : null);
      if (!existing) {
        throw new Error('Поездка не найдена');
      }

      const now = Date.now();
      const updatedTrip: Trip = {
        ...existing,
        status,
        updatedAt: now,
      };

      const nextTrips = sortTrips(
        tripsRef.current.map((t) => (t.id === tripId ? updatedTrip : t)),
      );
      tripsRef.current = nextTrips;
      setTrips(nextTrips);

      if (activeBundleRef.current?.trip.id === tripId) {
        const nextBundle: TripBundle = {
          ...activeBundleRef.current,
          trip: updatedTrip,
        };
        activeBundleRef.current = nextBundle;
        setActiveBundle(nextBundle);
      }

      await saveTrip(updatedTrip);
      await enqueueOutbox({
        tripId,
        entityType: 'trip',
        entityId: tripId,
        action: 'upsert',
        payload: updatedTrip,
        createdAt: now,
      });
      await refreshOutboxState();
    },
    [refreshOutboxState],
  );

  const deleteTrip = useCallback(
    async (tripId: string): Promise<void> => {
      const existing =
        tripsRef.current.find((t) => t.id === tripId) ??
        (activeBundleRef.current?.trip.id === tripId ? activeBundleRef.current.trip : undefined);
      const now = Date.now();

      const nextTrips = tripsRef.current.filter((t) => t.id !== tripId);
      tripsRef.current = nextTrips;
      setTrips(nextTrips);
      setTripSummaries((prev) => {
        const next = { ...prev };
        delete next[tripId];
        return next;
      });

      if (activeTripIdRef.current === tripId) {
        activeTripIdRef.current = null;
        activeBundleRef.current = null;
        setActiveTripId(null);
        setActiveBundle(null);
      }

      await softDeleteTrip(tripId, now);
      await removeOutboxByTripId(tripId);
      await enqueueOutbox({
        tripId,
        entityType: 'trip',
        entityId: tripId,
        action: 'delete',
        payload: existing
          ? { ...existing, deleted: true, updatedAt: now }
          : { id: tripId, deleted: true, updatedAt: now },
        createdAt: now,
      });
      await refreshOutboxState();
    },
    [refreshOutboxState],
  );

  const addParticipant = useCallback(
    async (rawName: string, options?: AddParticipantOptions): Promise<Participant> => {
      const bundle = activeBundleRef.current;
      if (!bundle) {
        throw new Error('Поездка не выбрана');
      }

      const name = cleanName(rawName);
      if (!name) {
        throw new Error('Введите имя участника');
      }

      const normalizedNew = name.toLocaleLowerCase('ru-RU');
      const duplicate = bundle.participants.some(
        (p) => !p.deleted && p.name.toLocaleLowerCase('ru-RU') === normalizedNew,
      );
      if (duplicate) {
        throw new Error('Участник с таким именем уже добавлен');
      }

      const now = Date.now();
      const participant: Participant = {
        id: generateId(),
        tripId: bundle.trip.id,
        name,
        createdAt: now,
        updatedAt: now,
      };

      const previousActiveParticipants = bundle.participants.filter((p) => !p.deleted);
      const sharedIds = options?.includeInSharedExpenses
        ? new Set(getSharedExpenseIds(bundle.expenses, previousActiveParticipants))
        : new Set<string>();

      const updatedExpenses: Expense[] = [];
      const nextExpenses =
        sharedIds.size > 0
          ? sortExpenses(
              bundle.expenses.map((expense) => {
                if (expense.deleted || !sharedIds.has(expense.id)) {
                  return expense;
                }
                const nextExpense: Expense = {
                  ...expense,
                  participantIds: Array.from(
                    new Set([...expense.participantIds, participant.id]),
                  ),
                  updatedAt: now,
                };
                updatedExpenses.push(nextExpense);
                return nextExpense;
              }),
            )
          : bundle.expenses;

      const nextBundle: TripBundle = {
        ...bundle,
        participants: [...bundle.participants, participant],
        expenses: nextExpenses,
      };
      activeBundleRef.current = nextBundle;
      setActiveBundle(nextBundle);
      setTripSummaries((prev) => ({
        ...prev,
        [bundle.trip.id]: computeBundleSummary(nextBundle),
      }));

      await saveParticipant(participant);
      if (updatedExpenses.length > 0) {
        await saveExpenses(updatedExpenses);
      }

      await enqueueOutbox({
        tripId: bundle.trip.id,
        entityType: 'participant',
        entityId: participant.id,
        action: 'upsert',
        payload: participant,
        createdAt: now,
      });

      for (let i = 0; i < updatedExpenses.length; i += 1) {
        const expense = updatedExpenses[i];
        await enqueueOutbox({
          tripId: bundle.trip.id,
          entityType: 'expense',
          entityId: expense.id,
          action: 'upsert',
          payload: expense,
          createdAt: now + i + 1,
        });
      }

      await recordFriends([name], now);
      const suggestions = await getFriendSuggestions();
      setFriendSuggestions(suggestions);

      await refreshOutboxState();
      return participant;
    },
    [refreshOutboxState],
  );

  const updateParticipantExpenses = useCallback(
    async (participantId: string, selectedExpenseIds: string[]): Promise<number> => {
      const bundle = activeBundleRef.current;
      if (!bundle) {
        throw new Error('Поездка не выбрана');
      }

      const activeParticipants = bundle.participants.filter((p) => !p.deleted);
      if (!activeParticipants.some((p) => p.id === participantId)) {
        throw new Error('Участник не найден');
      }

      const now = Date.now();
      const changedExpenses = computeParticipantExpenseUpdates({
        expenses: bundle.expenses,
        activeParticipants,
        participantId,
        selectedExpenseIds,
        now,
      });

      if (changedExpenses.length === 0) {
        return 0;
      }

      const changedById = new Map(changedExpenses.map((e) => [e.id, e]));
      const nextBundle: TripBundle = {
        ...bundle,
        expenses: sortExpenses(
          bundle.expenses.map((expense) => changedById.get(expense.id) ?? expense),
        ),
      };
      activeBundleRef.current = nextBundle;
      setActiveBundle(nextBundle);
      setTripSummaries((prev) => ({
        ...prev,
        [bundle.trip.id]: computeBundleSummary(nextBundle),
      }));

      await saveExpenses(changedExpenses);
      for (let i = 0; i < changedExpenses.length; i += 1) {
        const expense = changedExpenses[i];
        await enqueueOutbox({
          tripId: bundle.trip.id,
          entityType: 'expense',
          entityId: expense.id,
          action: 'upsert',
          payload: expense,
          createdAt: now + i,
        });
      }

      await refreshOutboxState();
      return changedExpenses.length;
    },
    [refreshOutboxState],
  );

  const removeParticipant = useCallback(
    async (participantId: string): Promise<void> => {
      const bundle = activeBundleRef.current;
      if (!bundle) {
        throw new Error('Поездка не выбрана');
      }

      const activeParticipants = bundle.participants.filter((p) => !p.deleted);
      const target = activeParticipants.find((p) => p.id === participantId);
      if (!target) {
        throw new Error('Участник не найден');
      }

      if (activeParticipants.length <= 1) {
        throw new Error('В поездке должен остаться хотя бы один участник');
      }

      const hasActiveExpenses = bundle.expenses.some(
        (expense) =>
          !expense.deleted &&
          (expense.payerId === participantId ||
            expense.participantIds.includes(participantId)),
      );
      if (hasActiveExpenses) {
        throw new Error('Нельзя удалить участника, который участвует в тратах');
      }

      const now = Date.now();
      const nextBundle: TripBundle = {
        ...bundle,
        participants: bundle.participants.filter((p) => p.id !== participantId),
      };
      activeBundleRef.current = nextBundle;
      setActiveBundle(nextBundle);
      setTripSummaries((prev) => ({
        ...prev,
        [bundle.trip.id]: computeBundleSummary(nextBundle),
      }));

      await softDeleteParticipant(participantId, now);
      await enqueueOutbox({
        tripId: bundle.trip.id,
        entityType: 'participant',
        entityId: participantId,
        action: 'delete',
        payload: { ...target, deleted: true, updatedAt: now },
        createdAt: now,
      });
      await refreshOutboxState();
    },
    [refreshOutboxState],
  );

  const addExpense = useCallback(
    async (input: AddExpenseInput): Promise<Expense> => {
      const bundle = activeBundleRef.current;
      if (!bundle) {
        throw new Error('Поездка не выбрана');
      }
      if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
        throw new Error('Сумма траты должна быть больше нуля');
      }

      const activeIds = new Set(
        bundle.participants.filter((p) => !p.deleted).map((p) => p.id),
      );
      const participantIds = Array.from(
        new Set(input.participantIds.filter((id) => activeIds.has(id))),
      );
      if (participantIds.length === 0) {
        throw new Error('Выберите хотя бы одного участника для деления траты');
      }

      const now = Date.now();
      const expense: Expense = {
        id: generateId(),
        tripId: bundle.trip.id,
        amountCents: input.amountCents,
        payerId: input.payerId,
        participantIds,
        category: input.category,
        comment: resolveExpenseComment(input.comment, input.category),
        createdAt: now,
        updatedAt: now,
      };

      const nextBundle: TripBundle = {
        ...bundle,
        expenses: sortExpenses([expense, ...bundle.expenses]),
      };
      activeBundleRef.current = nextBundle;
      setActiveBundle(nextBundle);
      setTripSummaries((prev) => ({
        ...prev,
        [bundle.trip.id]: computeBundleSummary(nextBundle),
      }));

      await saveExpense(expense);
      await enqueueOutbox({
        tripId: bundle.trip.id,
        entityType: 'expense',
        entityId: expense.id,
        action: 'upsert',
        payload: expense,
        createdAt: now,
      });
      await refreshOutboxState();
      return expense;
    },
    [refreshOutboxState],
  );

  const updateExpense = useCallback(
    async (input: UpdateExpenseInput): Promise<Expense> => {
      const bundle = activeBundleRef.current;
      if (!bundle) {
        throw new Error('Поездка не выбрана');
      }

      const existing = bundle.expenses.find((e) => e.id === input.id);
      if (!existing) {
        throw new Error('Трата не найдена');
      }
      if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
        throw new Error('Сумма траты должна быть больше нуля');
      }

      const activeIds = new Set(
        bundle.participants.filter((p) => !p.deleted).map((p) => p.id),
      );
      const participantIds = Array.from(
        new Set(input.participantIds.filter((id) => activeIds.has(id))),
      );
      if (participantIds.length === 0) {
        throw new Error('Выберите хотя бы одного участника для деления траты');
      }

      const now = Date.now();
      const updatedExpense: Expense = {
        ...existing,
        amountCents: input.amountCents,
        payerId: input.payerId,
        participantIds,
        category: input.category,
        comment: resolveExpenseComment(input.comment, input.category),
        updatedAt: now,
      };

      const nextBundle: TripBundle = {
        ...bundle,
        expenses: sortExpenses(
          bundle.expenses.map((e) => (e.id === input.id ? updatedExpense : e)),
        ),
      };
      activeBundleRef.current = nextBundle;
      setActiveBundle(nextBundle);
      setTripSummaries((prev) => ({
        ...prev,
        [bundle.trip.id]: computeBundleSummary(nextBundle),
      }));

      await saveExpense(updatedExpense);
      await enqueueOutbox({
        tripId: bundle.trip.id,
        entityType: 'expense',
        entityId: updatedExpense.id,
        action: 'upsert',
        payload: updatedExpense,
        createdAt: now,
      });
      await refreshOutboxState();
      return updatedExpense;
    },
    [refreshOutboxState],
  );

  const deleteExpense = useCallback(
    async (expenseId: string): Promise<void> => {
      const bundle = activeBundleRef.current;
      if (!bundle) {
        throw new Error('Поездка не выбрана');
      }

      const existing = bundle.expenses.find((e) => e.id === expenseId);
      const now = Date.now();

      const nextBundle: TripBundle = {
        ...bundle,
        expenses: bundle.expenses.filter((e) => e.id !== expenseId),
      };
      activeBundleRef.current = nextBundle;
      setActiveBundle(nextBundle);
      setTripSummaries((prev) => ({
        ...prev,
        [bundle.trip.id]: computeBundleSummary(nextBundle),
      }));

      await softDeleteExpense(expenseId, now);
      await enqueueOutbox({
        tripId: bundle.trip.id,
        entityType: 'expense',
        entityId: expenseId,
        action: 'delete',
        payload: existing
          ? { ...existing, deleted: true, updatedAt: now }
          : { id: expenseId, deleted: true, updatedAt: now },
        createdAt: now,
      });
      await refreshOutboxState();
    },
    [refreshOutboxState],
  );

  const togglePaymentStatus = useCallback(
    async (input: TogglePaymentInput): Promise<PaymentRecord> => {
      const bundle = activeBundleRef.current;
      if (!bundle) {
        throw new Error('Поездка не выбрана');
      }

      const paymentId = makePaymentId(input.fromId, input.toId);
      const existing = bundle.payments.find(
        (p) =>
          p.id === paymentId ||
          (p.fromId === input.fromId && p.toId === input.toId),
      );

      const currentlyPaid = Boolean(
        existing && existing.paid && existing.amountCents === input.amountCents,
      );
      const now = Date.now();

      const nextRecord: PaymentRecord = {
        id: paymentId,
        tripId: bundle.trip.id,
        fromId: input.fromId,
        toId: input.toId,
        amountCents: input.amountCents,
        paid: !currentlyPaid,
        updatedAt: now,
      };

      const nextPayments = existing
        ? bundle.payments.map((p) => (p.id === existing.id ? nextRecord : p))
        : [...bundle.payments, nextRecord];

      const nextBundle: TripBundle = {
        ...bundle,
        payments: nextPayments,
      };
      activeBundleRef.current = nextBundle;
      setActiveBundle(nextBundle);

      await savePayment(nextRecord);
      await enqueueOutbox({
        tripId: bundle.trip.id,
        entityType: 'payment',
        entityId: nextRecord.id,
        action: 'upsert',
        payload: nextRecord,
        createdAt: now,
      });
      await refreshOutboxState();
      return nextRecord;
    },
    [refreshOutboxState],
  );

  const updateSettings = useCallback(async (partial: Partial<AppSettings>): Promise<void> => {
    const nextSettings: AppSettings = {
      ...settingsRef.current,
      ...partial,
    };

    settingsRef.current = nextSettings;
    setSettings(nextSettings);
    applyTheme(nextSettings.theme);
    writeCachedTheme(nextSettings.theme);

    await saveAppSettings(nextSettings);
  }, []);

  const syncNow = useCallback(async (): Promise<SyncResult> => {
    const result = await syncEngine.syncNow();
    setPendingCount(result.pendingCount);
    setSyncStatus(result.status);
    return result;
  }, [syncEngine]);

  const joinTrip = useCallback(
    async (code: string): Promise<JoinTripResult> => {
      const result = await syncEngine.joinTripByCode(code);
      const loadedTrips = await getTrips();
      const loadedSummaries = await getAllTripSummaries(loadedTrips);
      tripsRef.current = loadedTrips;
      activeTripIdRef.current = result.tripId;
      activeBundleRef.current = result.bundle;

      setTrips(loadedTrips);
      setTripSummaries(loadedSummaries);
      setActiveTripId(result.tripId);
      setActiveBundle(result.bundle);

      const names = result.bundle.participants
        .filter((p) => !p.deleted)
        .map((p) => p.name);
      if (names.length > 0) {
        await recordFriends(names);
        const suggestions = await getFriendSuggestions();
        setFriendSuggestions(suggestions);
      }

      return result;
    },
    [syncEngine],
  );

  const signInGoogle = useCallback(async (): Promise<AuthUserInfo> => {
    const user = await linkOrSignInWithGoogle();
    authUserRef.current = user;
    setAuthUser(user);
    void syncEngine.syncNow();
    return user;
  }, [syncEngine]);

  const signOut = useCallback(async (): Promise<void> => {
    await signOutUser();
    syncEngine.stopAllSubscriptions();
    authUserRef.current = null;
    setAuthUser(null);
  }, [syncEngine]);

  const exportTrip = useCallback(
    async (tripId: string): Promise<{ filename: string; json: string }> => {
      const bundle = await getTripBundle(tripId, { includeDeleted: true });
      if (!bundle || bundle.trip.deleted) {
        throw new Error('Вылазка не найдена');
      }
      const payload = createSingleTripExport(bundle);
      return {
        filename: buildBackupFilename('trip', bundle.trip),
        json: serializeBackup(payload),
      };
    },
    [],
  );

  const exportAllData = useCallback(
    async (): Promise<{ filename: string; json: string; tripCount: number }> => {
      const [allTrips, friends, currentSettings] = await Promise.all([
        getTrips(),
        getFriendSuggestions(),
        getAppSettings(),
      ]);

      const bundles = (
        await Promise.all(
          allTrips.map((trip) => getTripBundle(trip.id, { includeDeleted: true })),
        )
      ).filter((bundle): bundle is TripBundle => bundle !== null);

      const payload = createFullExport({
        trips: bundles,
        friends,
        settings: currentSettings,
      });

      return {
        filename: buildBackupFilename('all'),
        json: serializeBackup(payload),
        tripCount: bundles.length,
      };
    },
    [],
  );

  const importBackupJson = useCallback(
    async (rawText: string): Promise<ImportBackupResult> => {
      const payload = parseBackupJson(rawText);
      const bundles = payload.scope === 'trip' ? [payload.trip] : payload.trips;

      let addedTrips = 0;
      let mergedTrips = 0;
      const shouldEnqueueSync = isFirebaseConfigured();
      let outboxCursor = Date.now();
      const participantNamesToRecord: string[] = [];

      for (const incoming of bundles) {
        const existing = await getTripBundle(incoming.trip.id, { includeDeleted: true });
        const finalBundle = existing ? mergeTripBundles(existing, incoming) : incoming;

        if (existing) {
          mergedTrips += 1;
        } else {
          addedTrips += 1;
        }

        await saveTripBundle(finalBundle);

        if (shouldEnqueueSync) {
          await enqueueOutbox({
            tripId: finalBundle.trip.id,
            entityType: 'trip',
            entityId: finalBundle.trip.id,
            action: finalBundle.trip.deleted ? 'delete' : 'upsert',
            payload: finalBundle.trip,
            createdAt: outboxCursor++,
          });

          for (const participant of finalBundle.participants) {
            await enqueueOutbox({
              tripId: finalBundle.trip.id,
              entityType: 'participant',
              entityId: participant.id,
              action: participant.deleted ? 'delete' : 'upsert',
              payload: participant,
              createdAt: outboxCursor++,
            });
          }

          for (const expense of finalBundle.expenses) {
            await enqueueOutbox({
              tripId: finalBundle.trip.id,
              entityType: 'expense',
              entityId: expense.id,
              action: expense.deleted ? 'delete' : 'upsert',
              payload: expense,
              createdAt: outboxCursor++,
            });
          }

          for (const payment of finalBundle.payments) {
            await enqueueOutbox({
              tripId: finalBundle.trip.id,
              entityType: 'payment',
              entityId: payment.id,
              action: 'upsert',
              payload: payment,
              createdAt: outboxCursor++,
            });
          }
        }

        for (const participant of finalBundle.participants) {
          if (!participant.deleted) {
            participantNamesToRecord.push(participant.name);
          }
        }
      }

      let importedFriendsCount = 0;
      if (payload.scope === 'all' && payload.friends && payload.friends.length > 0) {
        importedFriendsCount = await mergeFriendSuggestions(payload.friends);
      } else if (participantNamesToRecord.length > 0) {
        await recordFriends(participantNamesToRecord);
        importedFriendsCount = participantNamesToRecord.length;
      }

      let settingsApplied = false;
      if (payload.scope === 'all' && payload.settings) {
        settingsRef.current = payload.settings;
        setSettings(payload.settings);
        applyTheme(payload.settings.theme);
        writeCachedTheme(payload.settings.theme);
        await saveAppSettings(payload.settings);
        settingsApplied = true;
      }

      await refreshFromLocalStore();
      const updatedFriends = await getFriendSuggestions();
      setFriendSuggestions(updatedFriends);
      await refreshOutboxState();

      return {
        scope: payload.scope,
        addedTrips,
        mergedTrips,
        totalTrips: bundles.length,
        importedFriendsCount,
        settingsApplied,
      };
    },
    [refreshFromLocalStore, refreshOutboxState],
  );

  const syncValue = useMemo<SyncContextValue>(
    () => ({
      syncStatus,
      pendingCount,
      isOnline,
      authUser,
      isFirebaseEnabled,
    }),
    [syncStatus, pendingCount, isOnline, authUser, isFirebaseEnabled],
  );

  const dataValue = useMemo<AppDataContextValue>(
    () => ({
      trips,
      tripSummaries,
      activeTripId,
      activeBundle,
      settings,
      friendSuggestions,
      isLoading,
    }),
    [
      trips,
      tripSummaries,
      activeTripId,
      activeBundle,
      settings,
      friendSuggestions,
      isLoading,
    ],
  );

  const actionsValue = useMemo<AppActionsContextValue>(
    () => ({
      createTrip,
      updateTripStatus,
      deleteTrip,
      selectTrip,
      addParticipant,
      removeParticipant,
      updateParticipantExpenses,
      addExpense,
      updateExpense,
      deleteExpense,
      togglePaymentStatus,
      updateSettings,
      syncNow,
      joinTrip,
      exportTrip,
      exportAllData,
      importBackupJson,
      signInGoogle,
      signOut,
    }),
    [
      createTrip,
      updateTripStatus,
      deleteTrip,
      selectTrip,
      addParticipant,
      removeParticipant,
      updateParticipantExpenses,
      addExpense,
      updateExpense,
      deleteExpense,
      togglePaymentStatus,
      updateSettings,
      syncNow,
      joinTrip,
      exportTrip,
      exportAllData,
      importBackupJson,
      signInGoogle,
      signOut,
    ],
  );

  return (
    <AppActionsContext.Provider value={actionsValue}>
      <SyncContext.Provider value={syncValue}>
        <AppDataContext.Provider value={dataValue}>{children}</AppDataContext.Provider>
      </SyncContext.Provider>
    </AppActionsContext.Provider>
  );
}

/** Returns synchronization, network, and Firebase auth state. */
export function useSyncState(): SyncContextValue {
  const context = useContext(SyncContext);
  if (!context) {
    throw new Error('useSyncState должен вызываться внутри AppProvider');
  }
  return context;
}

/** Returns local-first application data (trips, active bundle, settings, suggestions). */
export function useAppData(): AppDataContextValue {
  const context = useContext(AppDataContext);
  if (!context) {
    throw new Error('useAppData должен вызываться внутри AppProvider');
  }
  return context;
}

/** Returns memoized application action callbacks. */
export function useAppActions(): AppActionsContextValue {
  const context = useContext(AppActionsContext);
  if (!context) {
    throw new Error('useAppActions должен вызываться внутри AppProvider');
  }
  return context;
}

/** Returns the combined Fish&Split application state and actions. */
export function useApp(): AppContextValue {
  const data = useContext(AppDataContext);
  const sync = useContext(SyncContext);
  const actions = useContext(AppActionsContext);
  if (!data || !sync || !actions) {
    throw new Error('useApp должен вызываться внутри AppProvider');
  }
  return useMemo(() => ({ ...data, ...sync, ...actions }), [data, sync, actions]);
}
