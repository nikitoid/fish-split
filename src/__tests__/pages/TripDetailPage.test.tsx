import { useEffect } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TripDetailPage } from '../../pages/TripDetailPage';
import { resetDB } from '../../storage/db';
import { recordFriends } from '../../storage/friendsBook';
import { saveExpense, saveParticipant, saveTrip } from '../../storage/localStore';
import { AppProvider, useApp, type AppContextValue } from '../../store/AppContext';
import { resetFirebaseServicesForTests } from '../../sync/firebaseConfig';
import type { Expense, Participant, Trip } from '../../types';

const BASE_TRIP: Trip = {
  id: 'trip-1',
  title: 'Выезд на Волгу',
  date: '2026-07-15',
  currency: 'RUB',
  status: 'active',
  joinCode: 'VLG777',
  createdAt: 1000,
  updatedAt: 1000,
};

const BASE_PARTICIPANTS: Participant[] = [
  { id: 'p1', tripId: 'trip-1', name: 'Иван', createdAt: 1000, updatedAt: 1000 },
  { id: 'p2', tripId: 'trip-1', name: 'Пётр', createdAt: 1001, updatedAt: 1001 },
  { id: 'p3', tripId: 'trip-1', name: 'Сергей', createdAt: 1002, updatedAt: 1002 },
  { id: 'p4', tripId: 'trip-1', name: 'Антон', createdAt: 1003, updatedAt: 1003 },
];

const BASE_EXPENSES: Expense[] = [
  {
    id: 'e1',
    tripId: 'trip-1',
    amountCents: 200000,
    payerId: 'p1',
    participantIds: ['p1', 'p2', 'p3', 'p4'],
    category: 'bait',
    comment: 'Прикормка и черви',
    createdAt: 2000,
    updatedAt: 2000,
  },
  {
    id: 'e2',
    tripId: 'trip-1',
    amountCents: 120000,
    payerId: 'p2',
    participantIds: ['p1', 'p2', 'p3'],
    category: 'drinks',
    comment: 'Пиво на вечер',
    createdAt: 3000,
    updatedAt: 3000,
  },
];

async function seedTripData() {
  await saveTrip(BASE_TRIP);
  for (const participant of BASE_PARTICIPANTS) {
    await saveParticipant(participant);
  }
  for (const expense of BASE_EXPENSES) {
    await saveExpense(expense);
  }
}

function renderTripDetailPage(tripId = 'trip-1') {
  let latestContext: AppContextValue | null = null;

  function Harness() {
    const ctx = useApp();
    latestContext = ctx;

    useEffect(() => {
      if (!ctx.isLoading && ctx.activeTripId !== tripId) {
        void ctx.selectTrip(tripId);
      }
    }, [ctx.isLoading, ctx.activeTripId, ctx.selectTrip]);

    if (!ctx.activeBundle) {
      return <div>Загрузка поездки...</div>;
    }

    return <TripDetailPage />;
  }

  const rendered = render(
    <AppProvider>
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
        expect(latestContext?.activeBundle?.trip.id).toBe(tripId);
      });
    },
  };
}

describe('TripDetailPage', () => {
  beforeEach(async () => {
    await resetDB();
    resetFirebaseServicesForTests();
    vi.restoreAllMocks();
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: vi.fn((query: string) => ({
        matches: query.includes('768px'),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(() => true),
      })),
    });
  });

  it('показывает общую сумму поездки, дату, код приглашения, копирование ссылки и анимированные вкладки', async () => {
    await seedTripData();
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const { waitUntilReady, container } = renderTripDetailPage();
    await waitUntilReady();

    expect(screen.getByText(/Всего потрачено/i)).toBeInTheDocument();
    expect(screen.getByText('3 200 ₽')).toBeInTheDocument();
    expect(screen.getByText(/15\.07\.2026/)).toBeInTheDocument();
    expect(screen.getByText(/VLG777/)).toBeInTheDocument();

    const expensesTab = screen.getByRole('tab', { name: /Траты/i });
    const settlementTab = screen.getByRole('tab', { name: /Расчёт/i });
    const participantsTab = screen.getByRole('tab', { name: /Участники/i });

    expect(expensesTab).toBeInTheDocument();
    expect(settlementTab).toBeInTheDocument();
    expect(participantsTab).toBeInTheDocument();
    expect(expensesTab.querySelector('[data-slot="tabs-indicator"]')).toBeInTheDocument();

    await user.click(participantsTab);
    expect(participantsTab.querySelector('[data-slot="tabs-indicator"]')).toBeInTheDocument();
    expect(expensesTab.querySelector('[data-slot="tabs-indicator"]')).not.toBeInTheDocument();
    expect(container.querySelectorAll('[data-slot="tabs-indicator"]')).toHaveLength(1);
    expect(container.querySelectorAll('ul [data-slot="avatar"]').length).toBeGreaterThanOrEqual(4);

    await user.click(expensesTab);
    expect(expensesTab.querySelector('[data-slot="tabs-indicator"]')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Скопировать ссылку/i }));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    expect(writeText.mock.calls[0][0]).toContain('?join=VLG777');
  });

  it('отображает список трат с аватаром плательщика и пометкой деления и позволяет добавить и отредактировать трату', async () => {
    await seedTripData();
    const user = userEvent.setup();
    const { waitUntilReady } = renderTripDetailPage();
    await waitUntilReady();

    const firstExpenseButton = screen.getByRole('button', { name: /Прикормка и черви/i });
    expect(firstExpenseButton).toBeInTheDocument();
    expect(firstExpenseButton.querySelector('[data-slot="avatar"]')).toBeInTheDocument();
    expect(screen.getByText('2 000 ₽')).toBeInTheDocument();
    expect(screen.getByText(/Оплатил: Иван/)).toBeInTheDocument();

    expect(screen.getByText('Пиво на вечер')).toBeInTheDocument();
    expect(screen.getByText('1 200 ₽')).toBeInTheDocument();
    expect(screen.getByText(/Оплатил: Пётр/)).toBeInTheDocument();
    expect(screen.getByText('На 3 из 4')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Добавить трату/i }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Сумма/i), '800');
    await user.click(screen.getByRole('button', { name: /Бензин и дорога/i }));
    await user.type(screen.getByLabelText(/Комментарий/i), 'Бензин на лодку');
    await user.click(screen.getByRole('button', { name: /^Добавить трату$/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    expect(screen.getByText('Бензин на лодку')).toBeInTheDocument();
    expect(screen.getByText('4 000 ₽')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Прикормка и черви/i }));
    expect(screen.getByRole('heading', { name: /Редактировать трату/i })).toBeInTheDocument();

    const amountInput = screen.getByLabelText(/Сумма/i);
    await user.clear(amountInput);
    await user.type(amountInput, '2500');
    await user.click(screen.getByRole('button', { name: /Сохранить изменения/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getByText('4 500 ₽')).toBeInTheDocument();
  });

  it('позволяет добавить участника внутри поездки и переключить статус поездки', async () => {
    await seedTripData();
    await recordFriends(['Дмитрий'], 2000);
    const user = userEvent.setup();
    const { waitUntilReady, getCtx } = renderTripDetailPage();
    await waitUntilReady();

    await user.click(screen.getByRole('tab', { name: /Участники/i }));

    await user.type(screen.getByLabelText(/Имя нового участника/i), 'Алексей');
    await user.click(screen.getByRole('button', { name: /^Добавить$/i }));

    await waitFor(() => {
      expect(screen.getByText('Алексей')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Добавить друга Дмитрий/i }));
    await waitFor(() => {
      expect(screen.getByText('Дмитрий')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Завершить вылазку/i }));
    await waitFor(() => {
      expect(getCtx().activeBundle?.trip.status).toBe('completed');
    });
    expect(screen.getByRole('button', { name: /Вернуть в активные/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Вернуть в активные/i }));
    await waitFor(() => {
      expect(getCtx().activeBundle?.trip.status).toBe('active');
    });
  });
});
