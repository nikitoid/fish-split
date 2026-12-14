import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PwaUpdateBanner } from '../../components/PwaUpdateBanner';

describe('PwaUpdateBanner', () => {
  it('не отображается, когда needRefresh=false', () => {
    const { container } = render(
      <PwaUpdateBanner needRefresh={false} onUpdate={vi.fn()} onDismiss={vi.fn()} />,
    );

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByText(/Доступна новая версия Fish&Split/i)).not.toBeInTheDocument();
  });

  it('отображает баннер при needRefresh=true и вызывает onUpdate по клику', async () => {
    const user = userEvent.setup();
    const onUpdate = vi.fn().mockResolvedValue(undefined);

    render(<PwaUpdateBanner needRefresh={true} onUpdate={onUpdate} onDismiss={vi.fn()} />);

    expect(
      screen.getByRole('region', { name: /Обновление приложения/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Доступна новая версия Fish&Split/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Обновить' }));
    expect(onUpdate).toHaveBeenCalledTimes(1);
  });

  it('вызывает onDismiss при нажатии кнопки закрытия', async () => {
    const user = userEvent.setup();
    const onDismiss = vi.fn();

    render(<PwaUpdateBanner needRefresh={true} onUpdate={vi.fn()} onDismiss={onDismiss} />);

    await user.click(
      screen.getByRole('button', { name: /Скрыть уведомление об обновлении/i }),
    );
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
