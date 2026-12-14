import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ShareSummarySheet } from '../../components/ShareSummarySheet';
import * as shareImageModule from '../../domain/shareImage';
import * as fileTransferModule from '../../lib/fileTransfer';
import type { TripBundle } from '../../types';

const SAMPLE_BUNDLE: TripBundle = {
  trip: {
    id: 'trip-1',
    title: 'Выезд на Волгу',
    date: '2026-07-15',
    currency: 'RUB',
    status: 'active',
    joinCode: 'VLG777',
    createdAt: 1000,
    updatedAt: 1000,
  },
  participants: [
    { id: 'p1', tripId: 'trip-1', name: 'Иван', createdAt: 1000, updatedAt: 1000 },
    { id: 'p2', tripId: 'trip-1', name: 'Пётр', createdAt: 1001, updatedAt: 1001 },
  ],
  expenses: [
    {
      id: 'e1',
      tripId: 'trip-1',
      amountCents: 100000,
      payerId: 'p2',
      participantIds: ['p1', 'p2'],
      category: 'food',
      comment: 'Уха',
      createdAt: 2000,
      updatedAt: 2000,
    },
  ],
  payments: [],
};

describe('ShareSummarySheet', () => {
  const originalShare = navigator.share;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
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

    URL.createObjectURL = vi.fn(() => 'blob:fishsplit-preview');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(navigator, 'share', {
      value: originalShare,
      configurable: true,
      writable: true,
    });
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it('рендерит превью картинки и отправляет PNG через shareFileOrDownload', async () => {
    const user = userEvent.setup();
    const fakeBlob = new Blob(['png-bytes'], { type: 'image/png' });
    vi.spyOn(shareImageModule, 'renderTripSummaryImageBlob').mockResolvedValue(fakeBlob);
    const shareSpy = vi
      .spyOn(fileTransferModule, 'shareFileOrDownload')
      .mockResolvedValue('shared');

    render(
      <ShareSummarySheet
        isOpen={true}
        onClose={vi.fn()}
        bundle={SAMPLE_BUNDLE}
        roundSettlements={true}
      />,
    );

    const previewImg = await screen.findByAltText(/Карточка итогов вылазки Выезд на Волгу/i);
    expect(previewImg).toHaveAttribute('src', 'blob:fishsplit-preview');

    await user.click(screen.getByRole('button', { name: /Поделиться картинкой/i }));

    await waitFor(() => {
      expect(shareSpy).toHaveBeenCalledTimes(1);
    });
    const [passedFile, passedOpts] = shareSpy.mock.calls[0];
    expect(passedFile.name).toBe('fishsplit-vyezd-na-volgu-2026-07-15.png');
    expect(passedFile.type).toBe('image/png');
    expect(passedOpts?.title).toContain('Выезд на Волгу');
  });

  it('скачивает PNG по кнопке «Скачать PNG»', async () => {
    const user = userEvent.setup();
    const fakeBlob = new Blob(['png-bytes'], { type: 'image/png' });
    vi.spyOn(shareImageModule, 'renderTripSummaryImageBlob').mockResolvedValue(fakeBlob);
    const downloadSpy = vi.spyOn(fileTransferModule, 'downloadBlob').mockImplementation(() => {});

    render(
      <ShareSummarySheet
        isOpen={true}
        onClose={vi.fn()}
        bundle={SAMPLE_BUNDLE}
        roundSettlements={true}
      />,
    );

    await screen.findByAltText(/Карточка итогов вылазки Выезд на Волгу/i);
    await user.click(screen.getByRole('button', { name: /Скачать PNG/i }));

    expect(downloadSpy).toHaveBeenCalledWith(
      fakeBlob,
      'fishsplit-vyezd-na-volgu-2026-07-15.png',
    );
  });

  it('показывает fallback при ошибке рендера canvas и оставляет доступным «Поделиться текстом»', async () => {
    const user = userEvent.setup();
    vi.spyOn(shareImageModule, 'renderTripSummaryImageBlob').mockRejectedValue(
      new Error('Canvas unavailable'),
    );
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
      <ShareSummarySheet
        isOpen={true}
        onClose={vi.fn()}
        bundle={SAMPLE_BUNDLE}
        roundSettlements={true}
      />,
    );

    expect(await screen.findByText(/Предпросмотр картинки недоступен/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Поделиться картинкой/i })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /Поделиться текстом/i }));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    expect(writeText.mock.calls[0][0]).toContain('Иван → Пётр: 500 ₽');
    expect(screen.getByText(/Скопировано/i)).toBeInTheDocument();
  });

  it('отменяет отложенный рендер картинки при быстром закрытии шторки', async () => {
    const renderSpy = vi
      .spyOn(shareImageModule, 'renderTripSummaryImageBlob')
      .mockResolvedValue(new Blob(['png'], { type: 'image/png' }));

    const { rerender } = render(
      <ShareSummarySheet
        isOpen={true}
        onClose={vi.fn()}
        bundle={SAMPLE_BUNDLE}
        roundSettlements={true}
      />,
    );

    expect(renderSpy).not.toHaveBeenCalled();

    rerender(
      <ShareSummarySheet
        isOpen={false}
        onClose={vi.fn()}
        bundle={SAMPLE_BUNDLE}
        roundSettlements={true}
      />,
    );

    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(renderSpy).not.toHaveBeenCalled();
  });
});
