import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SyncBadge } from '../../components/SyncBadge';

describe('SyncBadge', () => {
  it('отображает все состояния синхронизации с корректными подписями', () => {
    const { rerender } = render(<SyncBadge status="local" />);
    expect(screen.getByRole('button', { name: /Локально/i })).toHaveTextContent('Локально');

    rerender(<SyncBadge status="pending" pendingCount={3} />);
    expect(screen.getByRole('button', { name: /Ждёт сети/i })).toHaveTextContent('Ждёт сети (3)');

    rerender(<SyncBadge status="pending" pendingCount={0} />);
    expect(screen.getByRole('button', { name: /Ждёт сети/i })).toHaveTextContent('Ждёт сети');
    expect(screen.getByRole('button', { name: /Ждёт сети/i })).not.toHaveTextContent('(0)');

    rerender(<SyncBadge status="syncing" />);
    expect(screen.getByRole('button', { name: /Синхронизация/i })).toHaveTextContent(
      'Синхронизация...',
    );

    rerender(<SyncBadge status="synced" />);
    expect(screen.getByRole('button', { name: /Синхронизировано/i })).toHaveTextContent(
      'Синхронизировано',
    );

    rerender(<SyncBadge status="error" />);
    expect(screen.getByRole('button', { name: /Ошибка связи/i })).toHaveTextContent(
      'Ошибка связи',
    );
  });

  it('вызывает onSyncClick по клику, когда синхронизация доступна, и блокирует кнопку для local/syncing', async () => {
    const user = userEvent.setup();
    const onSyncClick = vi.fn();

    const { rerender } = render(
      <SyncBadge status="pending" pendingCount={2} onSyncClick={onSyncClick} />,
    );
    await user.click(screen.getByRole('button'));
    expect(onSyncClick).toHaveBeenCalledTimes(1);

    rerender(<SyncBadge status="synced" onSyncClick={onSyncClick} />);
    await user.click(screen.getByRole('button'));
    expect(onSyncClick).toHaveBeenCalledTimes(2);

    rerender(<SyncBadge status="error" onSyncClick={onSyncClick} />);
    await user.click(screen.getByRole('button'));
    expect(onSyncClick).toHaveBeenCalledTimes(3);

    rerender(<SyncBadge status="local" onSyncClick={onSyncClick} />);
    const localBtn = screen.getByRole('button');
    expect(localBtn).toBeDisabled();
    await user.click(localBtn);
    expect(onSyncClick).toHaveBeenCalledTimes(3);

    rerender(<SyncBadge status="syncing" onSyncClick={onSyncClick} />);
    const syncingBtn = screen.getByRole('button');
    expect(syncingBtn).toBeDisabled();
    await user.click(syncingBtn);
    expect(onSyncClick).toHaveBeenCalledTimes(3);
  });

  it('в компактном мобильном режиме скрывает подпись на мобилке и показывает счётчик для pending', () => {
    const { rerender } = render(<SyncBadge status="local" compactOnMobile />);
    const localBtn = screen.getByRole('button', { name: 'Статус синхронизации: Локально' });
    expect(localBtn).toHaveClass('size-11', 'sm:w-auto');

    const localLabel = screen.getByText('Локально');
    expect(localLabel).toHaveClass('sr-only', 'sm:not-sr-only');

    rerender(<SyncBadge status="pending" pendingCount={3} compactOnMobile />);
    expect(
      screen.getByRole('button', { name: 'Статус синхронизации: Ждёт сети (3)' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Ждёт сети (3)')).toHaveClass('sr-only', 'sm:not-sr-only');
    expect(screen.getByText('3')).toHaveClass('sm:hidden');

    rerender(<SyncBadge status="pending" pendingCount={12} compactOnMobile />);
    expect(screen.getByText('9+')).toHaveClass('sm:hidden');
  });
});
