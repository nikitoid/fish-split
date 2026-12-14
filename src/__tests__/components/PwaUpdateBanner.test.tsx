import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockUpdateServiceWorker = vi.fn<() => Promise<void>>();
const mockSetNeedRefresh = vi.fn<(value: boolean) => void>();
const mockSetOfflineReady = vi.fn<(value: boolean) => void>();
let mockNeedRefreshValue = false;
let mockOfflineReadyValue = false;

vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    needRefresh: [mockNeedRefreshValue, mockSetNeedRefresh],
    offlineReady: [mockOfflineReadyValue, mockSetOfflineReady],
    updateServiceWorker: mockUpdateServiceWorker,
  }),
}));

import { PwaUpdateBanner } from '../../components/PwaUpdateBanner';

describe('PwaUpdateBanner', () => {
  beforeEach(() => {
    mockNeedRefreshValue = false;
    mockOfflineReadyValue = false;
    mockUpdateServiceWorker.mockReset().mockResolvedValue(undefined);
    mockSetNeedRefresh.mockReset();
    mockSetOfflineReady.mockReset();
  });

  it('не отображается, когда обновление Service Worker не требуется', () => {
    mockNeedRefreshValue = false;
    const { container } = render(<PwaUpdateBanner />);

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByText(/Доступна новая версия Fish&Split/i)).not.toBeInTheDocument();
  });

  it('отображает баннер при наличии нового Service Worker и вызывает обновление по клику', async () => {
    const user = userEvent.setup();
    mockNeedRefreshValue = true;

    render(<PwaUpdateBanner />);

    expect(
      screen.getByRole('region', { name: /Обновление приложения/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Доступна новая версия Fish&Split/i)).toBeInTheDocument();

    const updateButton = screen.getByRole('button', { name: 'Обновить' });
    await user.click(updateButton);

    expect(mockUpdateServiceWorker).toHaveBeenCalledTimes(1);
    expect(mockUpdateServiceWorker).toHaveBeenCalledWith(true);
  });

  it('скрывает баннер при нажатии кнопки закрытия', async () => {
    const user = userEvent.setup();
    mockNeedRefreshValue = true;

    render(<PwaUpdateBanner />);

    const dismissButton = screen.getByRole('button', {
      name: /Скрыть уведомление об обновлении/i,
    });
    await user.click(dismissButton);

    expect(mockSetNeedRefresh).toHaveBeenCalledWith(false);
  });
});
