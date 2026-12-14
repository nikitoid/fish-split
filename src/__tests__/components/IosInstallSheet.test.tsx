import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { IosInstallSheet } from '../../components/IosInstallSheet';

describe('IosInstallSheet', () => {
  it('отображает 2 шага инструкции и закрывается по кнопке «Понятно»', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(<IosInstallSheet isOpen={true} onClose={onClose} />);

    expect(screen.getByText(/Установка на iPhone и iPad/i)).toBeInTheDocument();
    expect(screen.getByText(/1\. Откройте меню «Поделиться»/i)).toBeInTheDocument();
    expect(screen.getByText(/2\. Добавьте на экран/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Понятно' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
