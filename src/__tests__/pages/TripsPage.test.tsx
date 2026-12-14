import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TripsPage } from '../../pages/TripsPage';
import { resetDB } from '../../storage/db';
import { recordFriends } from '../../storage/friendsBook';
import { saveExpense, saveParticipant, saveTrip, saveTripBundle } from '../../storage/localStore';
import { AppProvider, useApp, type AppContextValue } from '../../store/AppContext';
import { resetFirebaseServicesForTests } from '../../sync/firebaseConfig';
import type { SyncEngine } from '../../sync/syncEngine';
import type { Expense, Participant, Trip, TripBundle } from '../../types';

function renderTripsPage(syncEngine?: SyncEngine) {
  let latestContext: AppContextValue | null = null;

  function Harness() {
    latestContext = useApp();
    return (
      <div>
        <div data-testid="active-trip-id">{latestContext.activeTripId ?? 'none'}</div>
        <TripsPage />
      </div>
    );
  }

  const rendered = render(
    <AppProvider syncEngine={syncEngine}>
      <Harness />
    </AppProvider>,
  );

  return {
    ...rendered,
    getCtx: () => {
      if (!latestContext) {
        throw new Error('AppContext is not initialized');
      }
      return latestContext;
    },
    waitUntilReady: async () => {
      await waitFor(() => {
        expect(latestContext?.isLoading).toBe(false);
      });
    },
  };
}

describe('TripsPage', () => {
  beforeEach(async () => {
    await resetDB();
    resetFirebaseServicesForTests();
    vi.restoreAllMocks();
  });

  it('отображает пустое состояние (empty state) с призывом создать первую рыбалку', async () => {
    const { waitUntilReady } = renderTripsPage();
    await waitUntilReady();

    expect(screen.getByText(/Пока нет вылазок/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Создать первую рыбалку/i })).toBeInTheDocument();
  });

  it('отображает разделённый список активных и завершённых поездок с датой, суммой и количеством участников', async () => {
    const activeTrip: Trip = {
      id: 'trip-active',
      title: 'Озеро Селигер',
      date: '2026-07-10',
      currency: 'RUB',
      status: 'active',
      joinCode: 'SLG123',
      createdAt: 1000,
      updatedAt: 1000,
    };
    const completedTrip: Trip = {
      id: 'trip-done',
      title: 'Река Ока',
      date: '2026-05-02',
      currency: 'RUB',
      status: 'completed',
      joinCode: 'OKA456',
      createdAt: 500,
      updatedAt: 500,
    };

    const p1: Participant = {
      id: 'p1',
      tripId: 'trip-active',
      name: 'Иван',
      createdAt: 1000,
      updatedAt: 1000,
    };
    const p2: Participant = {
      id: 'p2',
      tripId: 'trip-active',
      name: 'Пётр',
      createdAt: 1001,
      updatedAt: 1001,
    };
    const e1: Expense = {
      id: 'e1',
      tripId: 'trip-active',
      amountCents: 350000,
      payerId: 'p1',
      participantIds: ['p1', 'p2'],
      category: 'food',
      comment: 'Шашлык',
      createdAt: 1010,
      updatedAt: 1010,
    };

    const p3: Participant = {
      id: 'p3',
      tripId: 'trip-done',
      name: 'Сергей',
      createdAt: 500,
      updatedAt: 500,
    };
    const p4: Participant = {
      id: 'p4',
      tripId: 'trip-done',
      name: 'Антон',
      createdAt: 501,
      updatedAt: 501,
    };
    const p5: Participant = {
      id: 'p5',
      tripId: 'trip-done',
      name: 'Олег',
      createdAt: 502,
      updatedAt: 502,
    };
    const e2: Expense = {
      id: 'e2',
      tripId: 'trip-done',
      amountCents: 120000,
      payerId: 'p3',
      participantIds: ['p3', 'p4', 'p5'],
      category: 'fuel',
      comment: 'Бензин',
      createdAt: 510,
      updatedAt: 510,
    };

    await saveTrip(activeTrip);
    await saveParticipant(p1);
    await saveParticipant(p2);
    await saveExpense(e1);

    await saveTrip(completedTrip);
    await saveParticipant(p3);
    await saveParticipant(p4);
    await saveParticipant(p5);
    await saveExpense(e2);

    const { waitUntilReady } = renderTripsPage();
    await waitUntilReady();

    expect(screen.getByRole('heading', { name: /Активные поездки/i })).toBeInTheDocument();
    expect(screen.getByText(/Завершённые поездки/i)).toBeInTheDocument();

    expect(screen.getByText('Озеро Селигер')).toBeInTheDocument();
    expect(screen.getByText(/10\.07\.2026/)).toBeInTheDocument();
    expect(screen.getByText(/3 500 ₽/)).toBeInTheDocument();
    expect(screen.getByText(/2 участника/)).toBeInTheDocument();

    expect(screen.getByText('Река Ока')).toBeInTheDocument();
    expect(screen.getByText(/02\.05\.2026/)).toBeInTheDocument();
    expect(screen.getByText(/1 200 ₽/)).toBeInTheDocument();
    expect(screen.getByText(/3 участника/)).toBeInTheDocument();

    expect(screen.getByText('ИВ')).toBeInTheDocument();
    expect(screen.getByText('ПЁ')).toBeInTheDocument();
  });

  it('показывает Skeleton во время загрузки и стек Avatar с +N при более чем 4 участниках', async () => {
    const crowdedTrip: Trip = {
      id: 'trip-crowded',
      title: 'Большая компания',
      date: '2026-08-20',
      currency: 'RUB',
      status: 'active',
      joinCode: 'CRD123',
      createdAt: 2000,
      updatedAt: 2000,
    };
    const names = ['Иван Петров', 'Алексей', 'Сергей', 'Дмитрий', 'Максим', 'Олег'];
    await saveTrip(crowdedTrip);
    for (let i = 0; i < names.length; i += 1) {
      await saveParticipant({
        id: `pc-${i}`,
        tripId: 'trip-crowded',
        name: names[i],
        createdAt: 2000 + i,
        updatedAt: 2000 + i,
      });
    }

    const { container, waitUntilReady } = renderTripsPage();
    expect(container.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(0);

    await waitUntilReady();

    expect(screen.getByText('ИП')).toBeInTheDocument();
    expect(screen.getByText('+2')).toBeInTheDocument();
  });

  it('сворачивает и раскрывает секцию завершённых поездок', async () => {
    const completedTrip: Trip = {
      id: 'trip-toggle-done',
      title: 'Прошлая рыбалка',
      date: '2026-04-01',
      currency: 'RUB',
      status: 'completed',
      joinCode: 'DON999',
      createdAt: 1000,
      updatedAt: 1000,
    };
    await saveTrip(completedTrip);
    await saveParticipant({
      id: 'pt-1',
      tripId: 'trip-toggle-done',
      name: 'Иван',
      createdAt: 1000,
      updatedAt: 1000,
    });

    const user = userEvent.setup();
    const { waitUntilReady } = renderTripsPage();
    await waitUntilReady();

    const toggleBtn = screen.getByRole('button', { name: /Завершённые поездки \(1\)/i });
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Прошлая рыбалка')).toBeInTheDocument();

    await user.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
    await waitFor(() => {
      expect(screen.queryByText('Прошлая рыбалка')).not.toBeInTheDocument();
    });

    await user.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
    expect(await screen.findByText('Прошлая рыбалка')).toBeInTheDocument();
  });

  it('открывает CreateTripSheet без выбора валюты (всегда RUB), позволяет добавить участника вручную и из подсказок друзей и создаёт поездку', async () => {
    await recordFriends(['Алексей', 'Дмитрий'], 2000);
    const user = userEvent.setup();
    const { waitUntilReady, getCtx } = renderTripsPage();
    await waitUntilReady();

    await user.click(screen.getByRole('button', { name: /Новая вылазка/i }));

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /EUR/i })).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/Название поездки/i), 'Выезд на Волгу');

    await user.type(screen.getByLabelText(/Имя участника/i), 'Сергей');
    await user.click(screen.getByRole('button', { name: /Добавить участника/i }));

    await user.click(screen.getByRole('button', { name: /Добавить друга Алексей/i }));

    await user.click(screen.getByRole('button', { name: /Создать вылазку/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    expect(getCtx().trips).toHaveLength(1);
    expect(getCtx().trips[0].title).toBe('Выезд на Волгу');
    expect(getCtx().trips[0].currency).toBe('RUB');
    expect(getCtx().activeTripId).toBe(getCtx().trips[0].id);
    expect(getCtx().activeBundle?.participants.map((p) => p.name)).toEqual(['Сергей', 'Алексей']);
  });

  it('открывает JoinTripSheet, валидирует 6-значный код и вызывает подключение к поездке', async () => {
    const joinedBundle: TripBundle = {
      trip: {
        id: 'joined-trip',
        title: 'Рыбалка на Дону',
        date: '2026-08-01',
        currency: 'RUB',
        status: 'active',
        joinCode: 'AB12CD',
        createdAt: 3000,
        updatedAt: 3000,
      },
      participants: [
        {
          id: 'jp1',
          tripId: 'joined-trip',
          name: 'Иван',
          createdAt: 3000,
          updatedAt: 3000,
        },
        {
          id: 'jp2',
          tripId: 'joined-trip',
          name: 'Пётр',
          createdAt: 3001,
          updatedAt: 3001,
        },
      ],
      expenses: [],
      payments: [],
    };

    const joinTripByCode = vi.fn(async (code: string) => {
      await saveTripBundle(joinedBundle);
      return { tripId: joinedBundle.trip.id, bundle: joinedBundle, receivedCode: code };
    });

    const mockSyncEngine: SyncEngine = {
      getStatus: () => 'synced',
      syncNow: vi.fn(async () => ({
        status: 'synced' as const,
        syncedCount: 0,
        pendingCount: 0,
      })),
      joinTripByCode,
      subscribeTrip: () => () => undefined,
      subscribeUserTripsList: () => () => undefined,
      stopAllSubscriptions: () => undefined,
    };

    const user = userEvent.setup();
    const { waitUntilReady, getCtx } = renderTripsPage(mockSyncEngine);
    await waitUntilReady();

    await user.click(screen.getByRole('button', { name: /Присоединиться по коду/i }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();

    const codeInput = screen.getByLabelText(/Код поездки/i);
    await user.type(codeInput, 'AB1');
    await user.click(screen.getByRole('button', { name: /^Подключиться$/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(/6/);
    expect(joinTripByCode).not.toHaveBeenCalled();

    await user.clear(codeInput);
    await user.type(codeInput, 'ab12cd');
    await user.click(screen.getByRole('button', { name: /^Подключиться$/i }));

    await waitFor(() => {
      expect(joinTripByCode).toHaveBeenCalledWith('AB12CD');
    });

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(getCtx().activeTripId).toBe('joined-trip');
  });

  it('открывает выбранную поездку при нажатии на её карточку', async () => {
    const trip: Trip = {
      id: 'trip-click-1',
      title: 'Ахтуба 2026',
      date: '2026-09-12',
      currency: 'RUB',
      status: 'active',
      joinCode: 'AKH789',
      createdAt: 1000,
      updatedAt: 1000,
    };
    await saveTrip(trip);
    await saveParticipant({
      id: 'p-click-1',
      tripId: 'trip-click-1',
      name: 'Николай',
      createdAt: 1000,
      updatedAt: 1000,
    });

    const user = userEvent.setup();
    const { waitUntilReady } = renderTripsPage();
    await waitUntilReady();

    await user.click(screen.getByRole('button', { name: /Ахтуба 2026/i }));

    await waitFor(() => {
      expect(screen.getByTestId('active-trip-id')).toHaveTextContent('trip-click-1');
    });
  });

  it('копирует код поездки по нажатию на бейдж без открытия карточки', async () => {
    const trip: Trip = {
      id: 'trip-copy-1',
      title: 'Волга-матушка',
      date: '2026-09-14',
      currency: 'RUB',
      status: 'active',
      joinCode: 'VLG456',
      createdAt: 1000,
      updatedAt: 1000,
    };
    await saveTrip(trip);
    await saveParticipant({
      id: 'p-copy-1',
      tripId: 'trip-copy-1',
      name: 'Иван',
      createdAt: 1000,
      updatedAt: 1000,
    });

    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const { waitUntilReady } = renderTripsPage();
    await waitUntilReady();

    await user.click(screen.getByRole('button', { name: /Скопировать код VLG456/i }));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('VLG456');
    });
    expect(screen.getByTestId('active-trip-id')).toHaveTextContent('none');
    expect(screen.queryByRole('button', { name: /Удалить вылазку/i })).not.toBeInTheDocument();
  });
});
