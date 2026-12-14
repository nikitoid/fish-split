import type { CurrencyCode } from '../types';

export interface CurrencyMeta {
  code: CurrencyCode;
  symbol: string;
  name: string;
}

export const CURRENCY_META: Record<CurrencyCode, CurrencyMeta> = {
  RUB: { code: 'RUB', symbol: '₽', name: 'Российский рубль' },
  USD: { code: 'USD', symbol: '$', name: 'Доллар США' },
  EUR: { code: 'EUR', symbol: '€', name: 'Евро' },
  KZT: { code: 'KZT', symbol: '₸', name: 'Казахстанский тенге' },
  BYN: { code: 'BYN', symbol: 'Br', name: 'Белорусский рубль' },
};

export const CURRENCY_LIST: readonly CurrencyMeta[] = Object.values(CURRENCY_META);

export function parseAmountToCents(input: string): number | null {
  const normalized = input.replace(/[\s\u00A0\u202F]+/g, '');
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(normalized)) {
    return null;
  }

  const [wholePart, fracPart = ''] = normalized.split(/[.,]/);
  const wholeUnits = Number.parseInt(wholePart, 10);
  const centsPart = Number.parseInt(fracPart.padEnd(2, '0'), 10);
  const totalCents = wholeUnits * 100 + centsPart;

  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    return null;
  }

  return totalCents;
}

function formatGroupedInteger(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export function formatCents(
  cents: number,
  currency: CurrencyCode,
  options?: { roundToWhole?: boolean },
): string {
  const meta = CURRENCY_META[currency] ?? CURRENCY_META.RUB;
  const roundToWhole = options?.roundToWhole ?? false;
  const absCents = Math.abs(Math.round(cents));

  if (roundToWhole) {
    const roundedUnits = Math.floor((absCents + 50) / 100);
    const sign = cents < 0 && roundedUnits > 0 ? '-' : '';
    return `${sign}${formatGroupedInteger(roundedUnits)} ${meta.symbol}`;
  }

  const wholeUnits = Math.floor(absCents / 100);
  const remainderCents = absCents % 100;
  const sign = cents < 0 && absCents > 0 ? '-' : '';
  const fracStr = String(remainderCents).padStart(2, '0');

  return `${sign}${formatGroupedInteger(wholeUnits)},${fracStr} ${meta.symbol}`;
}
