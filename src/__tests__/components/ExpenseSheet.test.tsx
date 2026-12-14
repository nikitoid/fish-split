import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ExpenseSheet } from '../../components/ExpenseSheet';
import type { Expense, Participant } from '../../types';

const PARTICIPANTS: Participant[] = [
  { id: 'p1', tripId: 't1', name: 'Иван', createdAt: 100, updatedAt: 100 },
  { id: 'p2', tripId: 't1', name: 'Пётр', createdAt: 101, updatedAt: 101 },
  { id: 'p3', tripId: 't1', name: 'Сергей', createdAt: 102, updatedAt: 102 },
];

describe('ExpenseSheet', () => {
  it('позволяет ввести сумму, выбрать плательщика, категорию и сохранить трату', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    render(
      <ExpenseSheet
        isOpen
        onClose={onClose}
        currency="RUB"
        participants={PARTICIPANTS}
        onSave={onSave}
      />,
    );

    const amountInput = screen.getByLabelText(/Сумма/i);
    await user.type(amountInput, '1500,50');

    const petrPayerButton = screen.getByRole('button', { name: 'Пётр' });
    expect(petrPayerButton.querySelector('[data-slot="avatar"]')).toBeInTheDocument();
    await user.click(petrPayerButton);
    expect(petrPayerButton.querySelector('[data-slot="avatar"]')).toHaveClass('bg-transparent');
    expect(petrPayerButton.querySelector('[data-slot="avatar-fallback"]')).toHaveClass(
      'bg-primary-foreground',
      'text-primary',
    );
    await user.click(screen.getByRole('button', { name: /Пиво и напитки/i }));
    await user.type(screen.getByLabelText(/Комментарий/i), 'Светлое и лимонад');

    await user.click(screen.getByRole('button', { name: /Добавить трату/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith({
        amountCents: 150050,
        payerId: 'p2',
        participantIds: ['p1', 'p2', 'p3'],
        category: 'drinks',
        comment: 'Светлое и лимонад',
      });
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('по умолчанию выбирает всех участников и запрещает снять последнего оставшегося', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);

    render(
      <ExpenseSheet
        isOpen
        onClose={vi.fn()}
        currency="RUB"
        participants={PARTICIPANTS}
        onSave={onSave}
      />,
    );

    expect(screen.getByRole('status')).toHaveTextContent('Выбрано: 3 из 3');

    const ivanCheckbox = screen.getByRole('checkbox', { name: 'Иван' });
    const petrCheckbox = screen.getByRole('checkbox', { name: 'Пётр' });
    const sergeyCheckbox = screen.getByRole('checkbox', { name: 'Сергей' });

    expect(ivanCheckbox).toBeChecked();
    expect(petrCheckbox).toBeChecked();
    expect(sergeyCheckbox).toBeChecked();
    expect(
      ivanCheckbox.closest('label')?.querySelector('[data-slot="avatar"]'),
    ).not.toBeInTheDocument();

    await user.click(sergeyCheckbox);
    expect(screen.getByRole('status')).toHaveTextContent('Выбрано: 2 из 3');

    await user.click(petrCheckbox);
    expect(screen.getByRole('status')).toHaveTextContent('Выбрано: 1 из 3');
    expect(ivanCheckbox).toBeChecked();
    expect(ivanCheckbox).toBeDisabled();

    await user.type(screen.getByLabelText(/Сумма/i), '600');
    await user.click(screen.getByRole('button', { name: /Добавить трату/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          participantIds: ['p1'],
        }),
      );
    });

    await user.click(screen.getByRole('button', { name: /Выбрать всех/i }));
    expect(screen.getByRole('status')).toHaveTextContent('Выбрано: 3 из 3');
    expect(ivanCheckbox).not.toBeDisabled();
  });

  it('подставляет название категории, если комментарий не заполнен', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);

    render(
      <ExpenseSheet
        isOpen
        onClose={vi.fn()}
        currency="RUB"
        participants={PARTICIPANTS}
        onSave={onSave}
      />,
    );

    await user.type(screen.getByLabelText(/Сумма/i), '900');
    await user.click(screen.getByRole('button', { name: /Пиво и напитки/i }));
    await user.click(screen.getByRole('button', { name: /Добавить трату/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith({
        amountCents: 90000,
        payerId: 'p1',
        participantIds: ['p1', 'p2', 'p3'],
        category: 'drinks',
        comment: 'Пиво и напитки',
      });
    });
  });

  it('предзаполняет поля в режиме редактирования, сохраняет изменения и подтверждает удаление через AlertDialog', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onDelete = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    const existingExpense: Expense = {
      id: 'exp-1',
      tripId: 't1',
      amountCents: 245050,
      payerId: 'p2',
      participantIds: ['p1', 'p2'],
      category: 'food',
      comment: 'Шашлык и уголь',
      createdAt: 500,
      updatedAt: 500,
    };

    render(
      <ExpenseSheet
        isOpen
        onClose={onClose}
        currency="RUB"
        participants={PARTICIPANTS}
        expense={existingExpense}
        onSave={onSave}
        onDelete={onDelete}
      />,
    );

    expect(screen.getByRole('heading', { name: /Редактировать трату/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Сумма/i)).toHaveValue('2450,50');
    expect(screen.getByLabelText(/Комментарий/i)).toHaveValue('Шашлык и уголь');
    expect(screen.getByRole('button', { name: 'Пётр' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Еда и шашлык/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('checkbox', { name: 'Иван' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Пётр' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Сергей' })).not.toBeChecked();

    const amountInput = screen.getByLabelText(/Сумма/i);
    await user.clear(amountInput);
    await user.type(amountInput, '3000');
    await user.click(screen.getByRole('checkbox', { name: 'Сергей' }));
    await user.click(screen.getByRole('button', { name: /Сохранить изменения/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith({
        amountCents: 300000,
        payerId: 'p2',
        participantIds: ['p1', 'p2', 'p3'],
        category: 'food',
        comment: 'Шашлык и уголь',
      });
    });

    await user.click(screen.getByRole('button', { name: /Удалить трату/i }));
    const alertDialog = await screen.findByRole('alertdialog');
    expect(within(alertDialog).getByText(/Удалить трату\?/i)).toBeInTheDocument();
    expect(onDelete).not.toHaveBeenCalled();

    await user.click(within(alertDialog).getByRole('button', { name: /Отмена/i }));
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    });
    expect(onDelete).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /Удалить трату/i }));
    const confirmDialog = await screen.findByRole('alertdialog');
    await user.click(within(confirmDialog).getByRole('button', { name: /^Удалить$/i }));

    await waitFor(() => {
      expect(onDelete).toHaveBeenCalledWith('exp-1');
    });
  });
});
