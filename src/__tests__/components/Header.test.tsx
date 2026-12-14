import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Header } from '../../components/Header';

describe('Header', () => {
  it('на главном экране показывает заголовок бренда и текстовый статус синхронизации', () => {
    const { container } = render(
      <Header
        title="Fish&Split"
        showBack={false}
        syncStatus="local"
        pendingCount={0}
        onOpenSettings={vi.fn()}
      />,
    );

    const header = container.querySelector('header');
    expect(header).toHaveClass('bg-surface-1/98', 'md:backdrop-blur-md');
    expect(header).not.toHaveClass('backdrop-blur-md');

    const heading = screen.getByRole('heading', { level: 1, name: 'Fish&Split' });
    expect(heading).toHaveClass('truncate');
    expect(heading).toHaveAttribute('title', 'Fish&Split');

    const brandIcon = container.querySelector('img[src="/pwa-192x192.png"]');
    expect(brandIcon).toBeInTheDocument();
    expect(brandIcon).toHaveAttribute('aria-hidden', 'true');

    expect(screen.queryByRole('button', { name: 'Назад к списку поездок' })).not.toBeInTheDocument();

    const syncLabel = screen.getByText('Локально');
    expect(syncLabel).not.toHaveClass('sr-only');
  });

  it('при открытой вылазке показывает кнопку Назад, полный title и сворачивает SyncBadge на мобильных', async () => {
    const user = userEvent.setup();
    const onBack = vi.fn();
    const onOpenSettings = vi.fn();

    const { container } = render(
      <Header
        title="Завершающая вылазка на озеро"
        showBack
        onBack={onBack}
        syncStatus="local"
        pendingCount={0}
        onOpenSettings={onOpenSettings}
      />,
    );

    expect(container.querySelector('img[src="/pwa-192x192.png"]')).not.toBeInTheDocument();

    const heading = screen.getByRole('heading', {
      level: 1,
      name: 'Завершающая вылазка на озеро',
    });
    expect(heading).toHaveClass('min-w-0', 'truncate', 'text-base', 'sm:text-xl');
    expect(heading).toHaveAttribute('title', 'Завершающая вылазка на озеро');

    const syncButton = screen.getByRole('button', { name: 'Статус синхронизации: Локально' });
    expect(syncButton).toHaveClass('size-11', 'sm:w-auto');
    expect(screen.getByText('Локально')).toHaveClass('sr-only', 'sm:not-sr-only');

    await user.click(screen.getByRole('button', { name: 'Назад к списку поездок' }));
    expect(onBack).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Настройки' }));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });

  it('показывает точку-индикатор и обновлённый aria-label на кнопке Настроек при скрытом обновлении', () => {
    render(
      <Header
        title="Fish&Split"
        showBack={false}
        syncStatus="local"
        pendingCount={0}
        onOpenSettings={vi.fn()}
        hasUpdateAvailable
      />,
    );

    const settingsBtn = screen.getByRole('button', {
      name: 'Настройки (доступно обновление)',
    });
    expect(settingsBtn).toBeInTheDocument();
    expect(screen.getByTestId('settings-update-dot')).toBeInTheDocument();
  });
});
