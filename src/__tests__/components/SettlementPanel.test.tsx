import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SettlementPanel } from '../../components/SettlementPanel';
import { makePaymentId } from '../../domain/settlement';
import type { Expense, Participant, PaymentRecord, Trip, TripBundle } from '../../types';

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

const PARTICIPANTS: Participant[] = [
  { id: 'p1', tripId: 'trip-1', name: 'Иван', createdAt: 1000, updatedAt: 1000 },
  { id: 'p2', tripId: 'trip-1', name: 'Пётр', createdAt: 1001, updatedAt: 1001 },
  { id: 'p3', tripId: 'trip-1', name: 'Сергей', createdAt: 1002, updatedAt: 1002 },
];

function createBundle(overrides?: Partial<TripBundle>): TripBundle {
  return {
    trip: BASE_TRIP,
    participants: PARTICIPANTS,
    expenses: [
      {
        id: 'e1',
        tripId: 'trip-1',
        amountCents: 150000,
        payerId: 'p2',
        participantIds: ['p1', 'p2', 'p3'],
        category: 'food',
        comment: 'Шашлык',
        createdAt: 2000,
        updatedAt: 2000,
      },
    ],
    payments: [],
    ...overrides,
  };
}

describe('SettlementPanel', () => {
  const originalShare = navigator.share;

  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(navigator, 'share', {
      value: originalShare,
      configurable: true,
      writable: true,
    });
  });

  it('отображает оптимальные переводы и позволяет отметить перевод как «Оплачено»', async () => {
    const user = userEvent.setup();
    const onTogglePayment = vi.fn().mockResolvedValue(undefined);
    const bundle = createBundle();

    const { rerender } = render(
      <SettlementPanel
        bundle={bundle}
        roundSettlements={true}
        onTogglePayment={onTogglePayment}
      />,
    );

    expect(screen.getByText('Иван → Пётр')).toBeInTheDocument();
    expect(screen.getByText('Сергей → Пётр')).toBeInTheDocument();
    expect(screen.getAllByText('500 ₽')).toHaveLength(2);

    const ivanCheckbox = screen.getByRole('checkbox', {
      name: /Отметить перевод Иван → Пётр как оплаченный/i,
    });
    expect(ivanCheckbox).toHaveAttribute('aria-checked', 'false');

    await user.click(ivanCheckbox);

    expect(onTogglePayment).toHaveBeenCalledWith({
      fromId: 'p1',
      toId: 'p2',
      amountCents: 50000,
    });

    const paidRecord: PaymentRecord = {
      id: makePaymentId('p1', 'p2'),
      tripId: 'trip-1',
      fromId: 'p1',
      toId: 'p2',
      amountCents: 50000,
      paid: true,
      updatedAt: 3000,
    };

    rerender(
      <SettlementPanel
        bundle={createBundle({ payments: [paidRecord] })}
        roundSettlements={true}
        onTogglePayment={onTogglePayment}
      />,
    );

    const paidCheckbox = screen.getByRole('checkbox', {
      name: /Отметить перевод Иван → Пётр как оплаченный/i,
    });
    expect(paidCheckbox).toHaveAttribute('aria-checked', 'true');
    expect(paidCheckbox.closest('[data-paid]')).toHaveAttribute('data-paid', 'true');
    expect(screen.getByText('Оплачено')).toBeInTheDocument();
  });

  it('учитывает настройку roundSettlements при отображении копеек и целых сумм', () => {
    const expenseWithCents: Expense = {
      id: 'e-cents',
      tripId: 'trip-1',
      amountCents: 10000,
      payerId: 'p2',
      participantIds: ['p1', 'p2', 'p3'],
      category: 'bait',
      comment: 'Прикормка',
      createdAt: 2000,
      updatedAt: 2000,
    };
    const bundle = createBundle({ expenses: [expenseWithCents] });

    const { rerender } = render(
      <SettlementPanel
        bundle={bundle}
        roundSettlements={false}
        onTogglePayment={vi.fn()}
      />,
    );

    expect(screen.getByText('33,34 ₽')).toBeInTheDocument();
    expect(screen.getByText('33,33 ₽')).toBeInTheDocument();

    rerender(
      <SettlementPanel
        bundle={bundle}
        roundSettlements={true}
        onTogglePayment={vi.fn()}
      />,
    );

    expect(screen.getAllByText('33 ₽').length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText('33,34 ₽')).not.toBeInTheDocument();
    expect(screen.queryByText('33,33 ₽')).not.toBeInTheDocument();
  });

  it('показывает сводку по каждому участнику: потратил, доля и итоговый баланс', () => {
    const bundle = createBundle();

    render(
      <SettlementPanel
        bundle={bundle}
        roundSettlements={true}
        onTogglePayment={vi.fn()}
      />,
    );

    expect(screen.getByText('Иван')).toBeInTheDocument();
    expect(screen.getByText('Пётр')).toBeInTheDocument();
    expect(screen.getByText('Сергей')).toBeInTheDocument();

    expect(screen.getByText('+1 000 ₽')).toBeInTheDocument();
    expect(screen.getAllByText('-500 ₽')).toHaveLength(2);
    expect(screen.getByText(/Потратил: 1 500 ₽/)).toBeInTheDocument();
    expect(screen.getAllByText(/Доля: 500 ₽/)).toHaveLength(3);
  });

  it('вызывает navigator.share при клике на «Поделиться итогами», если Web Share API доступен', async () => {
    const user = userEvent.setup();
    const shareMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', {
      value: shareMock,
      configurable: true,
      writable: true,
    });

    render(
      <SettlementPanel
        bundle={createBundle()}
        roundSettlements={true}
        onTogglePayment={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Поделиться итогами/i }));
    const shareTextButton = await screen.findByRole('button', {
      name: /Поделиться текстом/i,
    });
    await user.click(shareTextButton);

    await waitFor(() => {
      expect(shareMock).toHaveBeenCalledTimes(1);
    });

    const payload = shareMock.mock.calls[0][0] as { title: string; text: string };
    expect(payload.title).toContain('Выезд на Волгу');
    expect(payload.text).toContain('Иван → Пётр: 500 ₽');
    expect(payload.text).toContain('Еда и шашлык');
  });

  it('копирует текст итогов в буфер и показывает «Скопировано», если navigator.share недоступен', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', {
      value: undefined,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    render(
      <SettlementPanel
        bundle={createBundle()}
        roundSettlements={true}
        onTogglePayment={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Поделиться итогами/i }));
    const shareTextButton = await screen.findByRole('button', {
      name: /Поделиться текстом/i,
    });
    await user.click(shareTextButton);

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    expect(writeText.mock.calls[0][0]).toContain('Fish&Split — Выезд на Волгу');
    expect(screen.getByText(/Скопировано/i)).toBeInTheDocument();
  });

  it('показывает пустое состояние «Все в расчёте», когда переводов нет', () => {
    const bundle = createBundle({ expenses: [] });

    render(
      <SettlementPanel
        bundle={bundle}
        roundSettlements={true}
        onTogglePayment={vi.fn()}
      />,
    );

    expect(screen.getByText('Все в расчёте')).toBeInTheDocument();
  });
});
