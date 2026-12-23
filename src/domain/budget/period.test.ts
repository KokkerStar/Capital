import { describe, expect, it } from 'vitest';
import { isInPeriod, periodDays, periodMonths, periodRange } from './period';

describe('budget period', () => {
  describe('periodRange', () => {
    it('returns inclusive start and end dates for a month and a leap year', () => {
      expect(periodRange({ kind: 'month', month: '2026-02' })).toEqual({
        start: '2026-02-01',
        end: '2026-02-28',
      });
      expect(periodRange({ kind: 'month', month: '2028-02' })).toEqual({
        start: '2028-02-01',
        end: '2028-02-29',
      });
      expect(periodRange({ kind: 'year', year: 2028 })).toEqual({
        start: '2028-01-01',
        end: '2028-12-31',
      });
    });
  });

  describe('isInPeriod', () => {
    it('checks period boundaries inclusively', () => {
      expect(isInPeriod('2026-12-31', { kind: 'year', year: 2026 })).toBe(true);
      expect(isInPeriod('2027-01-01', { kind: 'year', year: 2026 })).toBe(false);
      expect(isInPeriod('2026-01-01', { kind: 'year', year: 2026 })).toBe(true);
      expect(isInPeriod('2025-12-31', { kind: 'year', year: 2026 })).toBe(false);
      expect(isInPeriod('2026-02-28', { kind: 'month', month: '2026-02' })).toBe(true);
      expect(isInPeriod('2026-03-01', { kind: 'month', month: '2026-02' })).toBe(false);
    });
  });

  describe('periodDays', () => {
    it('computes total and elapsed days for past, current, and future month periods', () => {
      const feb2026 = { kind: 'month', month: '2026-02' } as const;
      expect(periodDays(feb2026, '2026-02-10')).toEqual({ total: 28, elapsed: 10 });
      expect(periodDays(feb2026, '2026-01-15')).toEqual({ total: 28, elapsed: 0 });
      expect(periodDays(feb2026, '2026-03-01')).toEqual({ total: 28, elapsed: 28 });
      expect(periodDays(feb2026, '2026-02-01')).toEqual({ total: 28, elapsed: 1 });
      expect(periodDays(feb2026, '2026-02-28')).toEqual({ total: 28, elapsed: 28 });
    });

    it('computes total and elapsed days for leap and non-leap years', () => {
      expect(periodDays({ kind: 'year', year: 2028 }, '2028-03-01')).toEqual({
        total: 366,
        elapsed: 61,
      });
      expect(periodDays({ kind: 'year', year: 2026 }, '2026-03-01')).toEqual({
        total: 365,
        elapsed: 60,
      });
      expect(periodDays({ kind: 'year', year: 2028 }, '2027-12-31')).toEqual({
        total: 366,
        elapsed: 0,
      });
      expect(periodDays({ kind: 'year', year: 2028 }, '2029-01-01')).toEqual({
        total: 366,
        elapsed: 366,
      });
    });
  });

  describe('periodMonths', () => {
    it('returns single month or all 12 months of a year', () => {
      expect(periodMonths({ kind: 'month', month: '2026-02' })).toEqual(['2026-02']);
      expect(periodMonths({ kind: 'year', year: 2026 })).toEqual([
        '2026-01',
        '2026-02',
        '2026-03',
        '2026-04',
        '2026-05',
        '2026-06',
        '2026-07',
        '2026-08',
        '2026-09',
        '2026-10',
        '2026-11',
        '2026-12',
      ]);
    });
  });
});
