import { useEffect, useRef } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TripDetailPage } from '../../pages/TripDetailPage';
import { resetDB } from '../../storage/db';
import { recordFriends } from '../../storage/friendsBook';
import { getTrip, saveExpense, saveParticipant, saveTrip } from '../../storage/localStore';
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
    const didInitSelectRef = useRef(false);

    useEffect(() => {
      if (!ctx.isLoading && !didInitSelectRef.current) {
        didInitSelectRef.current = true;
        if (ctx.activeTripId !== tripId) {
          void ctx.selectTrip(tripId);
        }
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

    await user.click(screen.getByRole('button', { name: /Скопировать код VLG777/i }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('VLG777');
    });

    await user.click(participantsTab);
    const copyCodeButtons = screen.getAllByRole('button', { name: /Скопировать код VLG777/i });
    await user.click(copyCodeButtons[copyCodeButtons.length - 1]);
    await waitFor(() => {
      expect(writeText).toHaveBeenLastCalledWith('VLG777');
    });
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

  it('по умолчанию включает нового участника только в общие траты и уважает снятие галочки', async () => {
    await seedTripData();
    const user = userEvent.setup();
    const { waitUntilReady, getCtx } = renderTripDetailPage();
    await waitUntilReady();

    await user.click(screen.getByRole('tab', { name: /Участники/i }));

    const sharedCheckbox = screen.getByRole('checkbox', {
      name: /Включить в общие траты \(1\)/i,
    });
    expect(sharedCheckbox).toBeChecked();
    expect(screen.getByText(/Индивидуальные траты не изменятся/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Имя нового участника/i), 'Алексей');
    await user.click(screen.getByRole('button', { name: /^Добавить$/i }));

    await waitFor(() => {
      expect(screen.getByText('Алексей')).toBeInTheDocument();
    });

    const alexey = getCtx().activeBundle!.participants.find((p) => p.name === 'Алексей')!;
    const e1AfterAlexey = getCtx().activeBundle!.expenses.find((e) => e.id === 'e1')!;
    const e2AfterAlexey = getCtx().activeBundle!.expenses.find((e) => e.id === 'e2')!;
    expect(e1AfterAlexey.participantIds).toContain(alexey.id);
    expect(e2AfterAlexey.participantIds).not.toContain(alexey.id);

    // Now uncheck and add Dmitry — should not be added to any expense
    const updatedSharedCheckbox = screen.getByRole('checkbox', {
      name: /Включить в общие траты \(1\)/i,
    });
    await user.click(updatedSharedCheckbox);
    expect(updatedSharedCheckbox).not.toBeChecked();

    await user.type(screen.getByLabelText(/Имя нового участника/i), 'Дмитрий');
    await user.click(screen.getByRole('button', { name: /^Добавить$/i }));

    await waitFor(() => {
      expect(screen.getByText('Дмитрий')).toBeInTheDocument();
    });

    const dmitry = getCtx().activeBundle!.participants.find((p) => p.name === 'Дмитрий')!;
    const e1AfterDmitry = getCtx().activeBundle!.expenses.find((e) => e.id === 'e1')!;
    const e2AfterDmitry = getCtx().activeBundle!.expenses.find((e) => e.id === 'e2')!;
    expect(e1AfterDmitry.participantIds).not.toContain(dmitry.id);
    expect(e2AfterDmitry.participantIds).not.toContain(dmitry.id);
  });

  it('позволяет массово управлять участием участника в тратах через шторку «Участие в тратах»', async () => {
    await seedTripData();
    const user = userEvent.setup();
    const { waitUntilReady, getCtx } = renderTripDetailPage();
    await waitUntilReady();

    await user.click(screen.getByRole('tab', { name: /Участники/i }));

    // Антон (p4) участвует в e1, но не в e2 (1 из 2)
    await user.click(
      screen.getByRole('button', { name: /Настроить участие в тратах для Антон/i }),
    );
    expect(await screen.findByRole('heading', { name: /Участие в тратах/i })).toBeInTheDocument();
    expect(screen.getByText(/Участвует: 1 из 2/i)).toBeInTheDocument();

    // Выбрать все -> 2 из 2
    await user.click(screen.getByRole('button', { name: /Выбрать все/i }));
    expect(screen.getByText(/Участвует: 2 из 2/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Сохранить$/i }));

    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: /Участие в тратах/i })).not.toBeInTheDocument();
    });
    expect(getCtx().activeBundle!.expenses.find((e) => e.id === 'e2')!.participantIds).toContain('p4');

    // Снять все -> 0 из 2 -> Антона можно удалить (т.к. он не плательщик)
    await user.click(
      screen.getByRole('button', { name: /Настроить участие в тратах для Антон/i }),
    );
    expect(await screen.findByRole('heading', { name: /Участие в тратах/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Снять все/i }));
    expect(screen.getByText(/Участвует: 0 из 2/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Сохранить$/i }));

    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: /Участие в тратах/i })).not.toBeInTheDocument();
    });

    const removeAntonButton = screen.getByRole('button', { name: /Удалить участника Антон/i });
    expect(removeAntonButton).not.toBeDisabled();
    await user.click(removeAntonButton);

    await waitFor(() => {
      expect(screen.queryByText('Антон')).not.toBeInTheDocument();
    });
  });

  it('показывает подтверждение удаления вылазки и удаляет её после подтверждения', async () => {
    await seedTripData();
    const user = userEvent.setup();
    const { waitUntilReady, getCtx } = renderTripDetailPage();
    await waitUntilReady();

    await user.click(screen.getByRole('button', { name: /Удалить вылазку/i }));
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    expect(screen.getByText(/Вылазка «Выезд на Волгу»/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Удалить вылазку$/i }));

    await waitFor(() => {
      expect(getCtx().activeTripId).toBeNull();
    });
    expect(getCtx().trips).toHaveLength(0);
    expect((await getTrip('trip-1'))?.deleted).toBe(true);
  });
});
