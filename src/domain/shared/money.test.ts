import { describe, expect, it } from 'vitest';
import {
  BASE_CURRENCY,
  formatAmountInput,
  formatMoney,
  isAmountMinor,
  isCurrencyCode,
  parseAmountInput,
  sumMinor,
} from './money';
import { err, ok } from './result';

const normalizeSpaces = (value: string): string => value.replace(/[\u00A0\u202F]/g, ' ');

describe('money', () => {
  describe('BASE_CURRENCY & isCurrencyCode', () => {
    it('defines PLN as base currency', () => {
      expect(BASE_CURRENCY).toBe('PLN');
    });

    it('validates ISO 4217 three uppercase letters', () => {
      expect(isCurrencyCode('PLN')).toBe(true);
      expect(isCurrencyCode('EUR')).toBe(true);
      expect(isCurrencyCode('pln')).toBe(false);
      expect(isCurrencyCode('PL')).toBe(false);
      expect(isCurrencyCode('PLNN')).toBe(false);
      expect(isCurrencyCode('123')).toBe(false);
    });
  });

  describe('isAmountMinor & sumMinor', () => {
    it('checks safe integers', () => {
      expect(isAmountMinor(0)).toBe(true);
      expect(isAmountMinor(-100)).toBe(true);
      expect(isAmountMinor(Number.MAX_SAFE_INTEGER)).toBe(true);
      expect(isAmountMinor(1.5)).toBe(false);
      expect(isAmountMinor(Number.NaN)).toBe(false);
      expect(isAmountMinor(Number.POSITIVE_INFINITY)).toBe(false);
      expect(isAmountMinor(Number.MAX_SAFE_INTEGER + 1)).toBe(false);
    });

    it('sums safe integer values', () => {
      expect(sumMinor([])).toBe(0);
      expect(sumMinor([100, -50, 25])).toBe(75);
    });

    it('throws RangeError on overflow or non-safe integer input', () => {
      expect(() => sumMinor([Number.MAX_SAFE_INTEGER, 1])).toThrow(RangeError);
      expect(() => sumMinor([Number.MIN_SAFE_INTEGER, -1])).toThrow(RangeError);
      expect(() => sumMinor([1.5])).toThrow(RangeError);
    });
  });

  describe('parseAmountInput', () => {
    it('parses valid Polish and standard decimal inputs without float drift', () => {
      expect(parseAmountInput('1 234,56')).toEqual(ok(123456));
      expect(parseAmountInput('1234.5')).toEqual(ok(123450));
      expect(parseAmountInput('0,05')).toEqual(ok(5));
      expect(parseAmountInput('-12,30')).toEqual(ok(-1230));
      expect(parseAmountInput('  7 ')).toEqual(ok(700));
      expect(parseAmountInput('1\u00A0000')).toEqual(ok(100000));
      expect(parseAmountInput('1\u202F234\u202F567,89')).toEqual(ok(123456789));
      expect(parseAmountInput('0,29')).toEqual(ok(29));
      expect(parseAmountInput('1,10')).toEqual(ok(110));
      expect(parseAmountInput('-0,00')).toEqual(ok(0));
    });

    it('returns empty for blank strings', () => {
      expect(parseAmountInput('')).toEqual(err('empty'));
      expect(parseAmountInput('   ')).toEqual(err('empty'));
    });

    it('returns tooManyDecimals when more than 2 fractional digits', () => {
      expect(parseAmountInput('12,345')).toEqual(err('tooManyDecimals'));
      expect(parseAmountInput('0.001')).toEqual(err('tooManyDecimals'));
    });

    it('returns invalidFormat for malformed inputs', () => {
      expect(parseAmountInput('abc')).toEqual(err('invalidFormat'));
      expect(parseAmountInput('1,2,3')).toEqual(err('invalidFormat'));
      expect(parseAmountInput('--5')).toEqual(err('invalidFormat'));
      expect(parseAmountInput('1 2 3,4.5')).toEqual(err('invalidFormat'));
      expect(parseAmountInput('12 34')).toEqual(err('invalidFormat'));
      expect(parseAmountInput('1234 567')).toEqual(err('invalidFormat'));
      expect(parseAmountInput('-')).toEqual(err('invalidFormat'));
      expect(parseAmountInput(',50')).toEqual(err('invalidFormat'));
      expect(parseAmountInput('12,')).toEqual(err('invalidFormat'));
    });

    it('returns outOfRange when value exceeds safe integer range', () => {
      expect(parseAmountInput('99999999999999999999')).toEqual(err('outOfRange'));
      expect(parseAmountInput('-99999999999999999999')).toEqual(err('outOfRange'));
    });
  });

  describe('formatAmountInput', () => {
    it('formats minor integer amounts for form input without thousands separators', () => {
      expect(formatAmountInput(123456)).toBe('1234,56');
      expect(formatAmountInput(-5)).toBe('-0,05');
      expect(formatAmountInput(0)).toBe('0,00');
      expect(formatAmountInput(-0)).toBe('0,00');
      expect(formatAmountInput(100)).toBe('1,00');
    });

    it('round-trips with parseAmountInput for representative values', () => {
      for (const value of [0, 1, -1, 99, 123456, -987654321]) {
        expect(parseAmountInput(formatAmountInput(value))).toEqual(ok(value));
      }
    });

    it('throws RangeError for non-safe integer inputs', () => {
      expect(() => formatAmountInput(1.5)).toThrow(RangeError);
      expect(() => formatAmountInput(Number.NaN)).toThrow(RangeError);
      expect(() => formatAmountInput(Number.POSITIVE_INFINITY)).toThrow(RangeError);
      expect(() => formatAmountInput(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
    });
  });

  describe('formatMoney', () => {
    it('formats PLN in pl-PL locale by default', () => {
      expect(normalizeSpaces(formatMoney(1234567, 'PLN'))).toBe('12 345,67 zł');
      expect(normalizeSpaces(formatMoney(123456, 'PLN'))).toBe('1234,56 zł');
      expect(normalizeSpaces(formatMoney(-500, 'PLN'))).toBe('-5,00 zł');
      expect(normalizeSpaces(formatMoney(0, 'PLN'))).toBe('0,00 zł');
    });
  });
});
