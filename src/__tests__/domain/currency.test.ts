import { describe, expect, it } from 'vitest';
import { CURRENCY_META, formatCents, parseAmountToCents } from '../../domain/currency';
import type { CurrencyCode } from '../../types';

describe('currency domain', () => {
  describe('CURRENCY_META', () => {
    it('contains metadata for all supported currencies', () => {
      const codes: CurrencyCode[] = ['RUB', 'USD', 'EUR', 'KZT', 'BYN'];
      for (const code of codes) {
        expect(CURRENCY_META[code]).toBeDefined();
        expect(CURRENCY_META[code].code).toBe(code);
        expect(CURRENCY_META[code].symbol.length).toBeGreaterThan(0);
        expect(CURRENCY_META[code].name.length).toBeGreaterThan(0);
      }

      expect(CURRENCY_META.RUB.symbol).toBe('₽');
      expect(CURRENCY_META.USD.symbol).toBe('$');
      expect(CURRENCY_META.EUR.symbol).toBe('€');
      expect(CURRENCY_META.KZT.symbol).toBe('₸');
      expect(CURRENCY_META.BYN.symbol).toBe('Br');
    });
  });

  describe('parseAmountToCents', () => {
    it('parses integer and decimal strings into integer cents', () => {
      expect(parseAmountToCents('100')).toBe(10000);
      expect(parseAmountToCents('123.45')).toBe(12345);
      expect(parseAmountToCents('123,5')).toBe(12350);
      expect(parseAmountToCents('1 250,05')).toBe(125005);
      expect(parseAmountToCents('0')).toBe(0);
      expect(parseAmountToCents('0.00')).toBe(0);
    });

    it('avoids floating-point precision traps', () => {
      expect(parseAmountToCents('19.99')).toBe(1999);
      expect(parseAmountToCents('1.15')).toBe(115);
      expect(parseAmountToCents('0.1')).toBe(10);
      expect(parseAmountToCents('0.01')).toBe(1);
    });

    it('returns null for invalid, empty, or negative inputs', () => {
      expect(parseAmountToCents('')).toBeNull();
      expect(parseAmountToCents('   ')).toBeNull();
      expect(parseAmountToCents('-100')).toBeNull();
      expect(parseAmountToCents('-0.50')).toBeNull();
      expect(parseAmountToCents('abc')).toBeNull();
      expect(parseAmountToCents('12.34.56')).toBeNull();
      expect(parseAmountToCents('.')).toBeNull();
      expect(parseAmountToCents('12.345')).toBeNull();
    });
  });

  describe('formatCents', () => {
    it('formats amounts with kopecks/cents by default and when roundToWhole is false', () => {
      expect(formatCents(10000, 'RUB')).toBe('100,00 ₽');
      expect(formatCents(12345, 'RUB', { roundToWhole: false })).toBe('123,45 ₽');
      expect(formatCents(123456, 'USD', { roundToWhole: false })).toBe('1 234,56 $');
      expect(formatCents(-5050, 'EUR', { roundToWhole: false })).toBe('-50,50 €');
      expect(formatCents(0, 'RUB', { roundToWhole: false })).toBe('0,00 ₽');
    });

    it('formats amounts rounded to whole units when roundToWhole is true', () => {
      expect(formatCents(12345, 'RUB', { roundToWhole: true })).toBe('123 ₽');
      expect(formatCents(12350, 'RUB', { roundToWhole: true })).toBe('124 ₽');
      expect(formatCents(100000, 'KZT', { roundToWhole: true })).toBe('1 000 ₸');
      expect(formatCents(5000, 'BYN', { roundToWhole: true })).toBe('50 Br');
      expect(formatCents(-10, 'RUB', { roundToWhole: true })).toBe('0 ₽');
      expect(formatCents(-12350, 'USD', { roundToWhole: true })).toBe('-124 $');
    });
  });
});
