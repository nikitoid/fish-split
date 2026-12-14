import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { resetDB } from '../../storage/db';
import { resetFirebaseServicesForTests } from '../../sync/firebaseConfig';

describe('fullFlow integration', () => {
  beforeEach(async () => {
    await resetDB();
    resetFirebaseServicesForTests();
    window.history.replaceState(null, '', '/');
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

  afterEach(async () => {
    window.history.replaceState(null, '', '/');
    await resetDB();
  });

  it('проходит сквозной сценарий: создание поездки, траты, расчёт, оплата и округление в настройках', async () => {
    const user = userEvent.setup();
    render(<App />);

    // 1. Создание поездки с тремя друзьями
    const createBtn = await screen.findByRole('button', { name: /Новая вылазка/i });
    await user.click(createBtn);

    await user.type(
      await screen.findByLabelText(/Название поездки/i),
      'Осенняя рыбалка на Оке',
    );
    const participantInput = screen.getByLabelText(/Имя участника/i);
    const addParticipantBtn = screen.getByRole('button', { name: /Добавить участника/i });

    for (const friend of ['Иван', 'Пётр', 'Сергей']) {
      await user.type(participantInput, friend);
      await user.click(addParticipantBtn);
    }

    await user.click(screen.getByRole('button', { name: /Создать вылазку/i }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Осенняя рыбалка на Оке' }),
    ).toBeInTheDocument();

    // 2. Добавление траты на прикормку (300 ₽, плательщик Иван, на всех троих)
    await user.click(await screen.findByRole('button', { name: /Добавить трату/i }));
    await user.type(await screen.findByLabelText(/Сумма/i), '300');
    await user.click(screen.getByRole('button', { name: 'Иван' }));
    await user.click(screen.getByRole('button', { name: /Рыбалка/i }));
    await user.click(screen.getByRole('button', { name: /^Добавить трату$/i }));

    expect((await screen.findAllByText('300 ₽')).length).toBeGreaterThanOrEqual(1);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // 3. Добавление траты на пиво (200.50 ₽, плательщик Пётр, без Сергея)
    await user.click(screen.getByRole('button', { name: /Добавить трату/i }));
    await user.type(screen.getByLabelText(/Сумма/i), '200.50');
    await user.click(screen.getByRole('button', { name: 'Пётр' }));
    await user.click(screen.getByRole('button', { name: /Пиво и напитки/i }));
    await user.click(screen.getByRole('checkbox', { name: 'Сергей' }));
    expect(screen.getByRole('status')).toHaveTextContent('Выбрано: 2 из 3');
    await user.click(screen.getByRole('button', { name: /^Добавить трату$/i }));

    expect(await screen.findByText('На 2 из 3')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // 4. Переход на вкладку «Расчёт» и проверка переводов и балансов (при округлении по умолчанию)
    const settlementTab = screen.queryByRole('tab', { name: /Расчёт/i });
    if (settlementTab) {
      await user.click(settlementTab);
    }

    const transferLabel = await screen.findByText('Сергей → Иван');
    const transferRow = transferLabel.closest('li');
    expect(transferRow).not.toBeNull();
    expect(within(transferRow as HTMLElement).getByText('100 ₽')).toBeInTheDocument();
    expect(transferRow).toHaveAttribute('data-paid', 'false');

    expect(screen.getByText(/Балансы участников/i)).toBeInTheDocument();
    expect(screen.getByText('+100 ₽')).toBeInTheDocument();

    // 5. Отметка перевода «Оплачено»
    const payCheckbox = screen.getByRole('checkbox', {
      name: /Отметить перевод Сергей → Иван как оплаченный/i,
    });
    await user.click(payCheckbox);

    await waitFor(() => {
      expect(transferRow).toHaveAttribute('data-paid', 'true');
    });
    expect(within(transferRow as HTMLElement).getByText('Оплачено')).toBeInTheDocument();

    // 6. Переключение в настройках «Показывать копейки» (выключить округление) и закрытие по Escape
    await user.click(screen.getByRole('button', { name: 'Настройки' }));
    const roundSwitch = await screen.findByRole('switch', {
      name: /Округлять переводы до целых/i,
    });
    expect(roundSwitch).toHaveAttribute('aria-checked', 'true');
    await user.click(roundSwitch);
    await waitFor(() => {
      expect(roundSwitch).toHaveAttribute('aria-checked', 'false');
    });

    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(
        screen.queryByRole('switch', { name: /Округлять переводы до целых/i }),
      ).not.toBeInTheDocument();
    });

    // После отключения округления переводы отображаются с точностью до копейки
    expect(await screen.findByText('99,75 ₽')).toBeInTheDocument();
    expect(screen.getByText('0,25 ₽')).toBeInTheDocument();
    expect(screen.getByText('Сергей → Пётр')).toBeInTheDocument();
  });
});
