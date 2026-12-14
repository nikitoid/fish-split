import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildTripImageFilename,
  buildTripSummaryCardData,
  computeCanvasDpr,
  renderTripSummaryCanvas,
  truncateText,
} from '../../domain/shareImage';
import type { TripBundle } from '../../types';

function createSampleBundle(overrides?: Partial<TripBundle>): TripBundle {
  return {
    trip: {
      id: 'trip-1',
      title: 'Выезд на Волгу 2026',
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
      { id: 'p3', tripId: 'trip-1', name: 'Сергей', createdAt: 1002, updatedAt: 1002 },
    ],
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
      {
        id: 'e2',
        tripId: 'trip-1',
        amountCents: 30000,
        payerId: 'p1',
        participantIds: ['p1', 'p2', 'p3'],
        category: 'bait',
        comment: 'Прикормка',
        createdAt: 2100,
        updatedAt: 2100,
      },
    ],
    payments: [
      {
        id: 'p3__p2',
        tripId: 'trip-1',
        fromId: 'p3',
        toId: 'p2',
        amountCents: 60000,
        paid: true,
        updatedAt: 3000,
      },
    ],
    ...overrides,
  };
}

describe('shareImage', () => {
  it('формирует данные карточки итогов без статусов оплаты переводов', () => {
    const data = buildTripSummaryCardData(createSampleBundle(), { roundToWhole: true });

    expect(data.title).toBe('Выезд на Волгу 2026');
    expect(data.formattedDate).toBe('15.07.2026');
    expect(data.participantCountLabel).toBe('3 участника');
    expect(data.totalFormatted).toBe('1 800 ₽');

    expect(data.transfers).toEqual([
      {
        fromName: 'Сергей',
        toName: 'Пётр',
        fromInitials: 'СЕ',
        toInitials: 'ПЁ',
        amountFormatted: '600 ₽',
      },
      {
        fromName: 'Иван',
        toName: 'Пётр',
        fromInitials: 'ИВ',
        toInitials: 'ПЁ',
        amountFormatted: '300 ₽',
      },
    ]);
    for (const transfer of data.transfers) {
      expect('paid' in transfer).toBe(false);
    }

    expect(data.categories[0]).toMatchObject({
      category: 'food',
      label: 'Еда и шашлык',
      amountFormatted: '1 500 ₽',
    });

    const petrBalance = data.balances.find((item) => item.name === 'Пётр');
    expect(petrBalance).toMatchObject({
      paidFormatted: '1 500 ₽',
      shareFormatted: '600 ₽',
      balanceFormatted: '+900 ₽',
      sign: 'positive',
    });

    const sergeyBalance = data.balances.find((item) => item.name === 'Сергей');
    expect(sergeyBalance).toMatchObject({
      balanceFormatted: '-600 ₽',
      sign: 'negative',
    });
  });

  it('корректно обрабатывает копейки при roundToWhole=false и пустые переводы', () => {
    const bundle = createSampleBundle({
      expenses: [
        {
          id: 'e-cents',
          tripId: 'trip-1',
          amountCents: 10000,
          payerId: 'p2',
          participantIds: ['p1', 'p2', 'p3'],
          category: 'bait',
          comment: 'Черви',
          createdAt: 2000,
          updatedAt: 2000,
        },
      ],
    });

    const exact = buildTripSummaryCardData(bundle, { roundToWhole: false });
    expect(exact.totalFormatted).toBe('100,00 ₽');
    expect(exact.transfers.map((t) => t.amountFormatted)).toEqual(['33,34 ₽', '33,33 ₽']);

    const emptyTransfers = buildTripSummaryCardData(createSampleBundle({ expenses: [] }), {
      roundToWhole: true,
    });
    expect(emptyTransfers.transfers).toEqual([]);
    expect(emptyTransfers.categories).toEqual([]);
    expect(emptyTransfers.balances.every((b) => b.sign === 'zero')).toBe(true);
  });

  it('генерирует безопасное имя PNG-файла с транслитерацией', () => {
    expect(
      buildTripImageFilename({ title: 'Выезд на Волгу!', date: '2026-07-15' }),
    ).toBe('fishsplit-vyezd-na-volgu-2026-07-15.png');

    expect(buildTripImageFilename({ title: '   ', date: '' })).toBe('fishsplit-trip-summary.png');
  });
});

describe('shareImage Canvas helpers', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('truncateText возвращает исходный текст, если он помещается, и обрезает бинарным поиском с O(log N) замерами', () => {
    const measureText = vi.fn((value: string) => ({ width: value.length * 10 }) as TextMetrics);
    const ctx = { measureText };

    expect(truncateText(ctx, 'Короткий', 100)).toBe('Короткий');
    expect(measureText).toHaveBeenCalledTimes(1);

    measureText.mockClear();
    const longText = 'А'.repeat(500);
    // maxWidth = 120 -> 11 chars + '…' (12 * 10 = 120)
    const truncated = truncateText(ctx, longText, 120);
    expect(truncated).toBe(`${'А'.repeat(11)}…`);
    expect(measureText.mock.calls.length).toBeLessThan(20);

    // Very narrow maxWidth -> first character + ellipsis
    expect(truncateText(ctx, 'ДлинноеИмя', 5)).toBe('Д…');
  });

  it('computeCanvasDpr адаптивно снижает DPR при превышении лимита высоты 4096px', () => {
    expect(computeCanvasDpr(1200)).toBe(2);
    expect(computeCanvasDpr(2048)).toBe(2);
    expect(computeCanvasDpr(3000)).toBeCloseTo(4096 / 3000, 6);
    expect(computeCanvasDpr(6000)).toBe(1);
  });

  it('renderTripSummaryCanvas использует адаптивный DPR для высоких карточек', () => {
    const scaleSpy = vi.fn();
    const mockCtx = {
      font: '',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      textAlign: 'left',
      textBaseline: 'top',
      measureText: (text: string) => ({ width: text.length * 8 }) as TextMetrics,
      scale: scaleSpy,
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      arcTo: vi.fn(),
      arc: vi.fn(),
      closePath: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      fillText: vi.fn(),
      createLinearGradient: () => ({ addColorStop: vi.fn() }),
    } as unknown as CanvasRenderingContext2D;

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mockCtx);

    const manyParticipants = Array.from({ length: 25 }, (_, index) => ({
      id: `p-${index}`,
      tripId: 'trip-1',
      name: `Участник ${index + 1}`,
      createdAt: 1000 + index,
      updatedAt: 1000 + index,
    }));

    const tallBundle = createSampleBundle({
      participants: manyParticipants,
      expenses: [
        {
          id: 'e-tall',
          tripId: 'trip-1',
          amountCents: 650000,
          payerId: 'p-0',
          participantIds: manyParticipants.map((p) => p.id),
          category: 'food',
          comment: 'Общий стол',
          createdAt: 2000,
          updatedAt: 2000,
        },
      ],
    });

    const canvas = renderTripSummaryCanvas(tallBundle, { roundToWhole: true, theme: 'light' });

    expect(canvas.height).toBeLessThanOrEqual(4096);
    expect(scaleSpy).toHaveBeenCalledTimes(1);
    const [dprX, dprY] = scaleSpy.mock.calls[0];
    expect(dprX).toBe(dprY);
    expect(dprX).toBeGreaterThanOrEqual(1);
    expect(dprX).toBeLessThan(2);
  });
});
