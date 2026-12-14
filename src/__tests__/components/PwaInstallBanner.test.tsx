import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PwaInstallBanner } from '../../components/PwaInstallBanner';

describe('PwaInstallBanner', () => {
  it('не рендерится при isOpen=false', () => {
    const { container } = render(
      <PwaInstallBanner
        isOpen={false}
        mode="native"
        onInstall={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it('отображает кнопку «Установить» в native-режиме и вызывает обработчики', async () => {
    const user = userEvent.setup();
    const onInstall = vi.fn().mockResolvedValue(undefined);
    const onDismiss = vi.fn();

    render(
      <PwaInstallBanner
        isOpen={true}
        mode="native"
        onInstall={onInstall}
        onDismiss={onDismiss}
      />,
    );

    expect(screen.getByRole('region', { name: 'Установка приложения' })).toBeInTheDocument();
    expect(screen.getByText(/Установить Fish&Split/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Установить' }));
    expect(onInstall).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Скрыть предложение установки' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('отображает кнопку «Как установить» в ios-режиме', async () => {
    const user = userEvent.setup();
    const onInstall = vi.fn();

    render(
      <PwaInstallBanner
        isOpen={true}
        mode="ios"
        onInstall={onInstall}
        onDismiss={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Как установить' }));
    expect(onInstall).toHaveBeenCalledTimes(1);
  });
});
