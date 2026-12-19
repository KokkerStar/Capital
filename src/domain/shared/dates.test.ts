import { describe, expect, it } from 'vitest';
import { compareIsoDate, formatIsoDate, isIsoDate } from './dates';

describe('dates', () => {
  describe('isIsoDate', () => {
    it('accepts valid ISO calendar dates including leap years', () => {
      expect(isIsoDate('2026-12-19')).toBe(true);
      expect(isIsoDate('2028-02-29')).toBe(true);
      expect(isIsoDate('2000-02-29')).toBe(true);
    });

    it('rejects invalid formats and non-existent calendar dates', () => {
      expect(isIsoDate('2026-02-29')).toBe(false);
      expect(isIsoDate('1900-02-29')).toBe(false);
      expect(isIsoDate('2026-13-01')).toBe(false);
      expect(isIsoDate('2026-00-10')).toBe(false);
      expect(isIsoDate('2026-04-31')).toBe(false);
      expect(isIsoDate('2026-1-05')).toBe(false);
      expect(isIsoDate('19.12.2026')).toBe(false);
      expect(isIsoDate('')).toBe(false);
    });
  });

  describe('compareIsoDate', () => {
    it('compares ISO dates chronologically', () => {
      expect(compareIsoDate('2026-01-02', '2026-01-10')).toBeLessThan(0);
      expect(compareIsoDate('2026-01-10', '2026-01-02')).toBeGreaterThan(0);
      expect(compareIsoDate('2026-01-10', '2026-01-10')).toBe(0);
    });
  });

  describe('formatIsoDate', () => {
    it('formats valid ISO dates in pl-PL locale by default', () => {
      expect(formatIsoDate('2026-12-19')).toBe('19.12.2026');
      expect(formatIsoDate('2026-01-05')).toBe('05.01.2026');
    });

    it('throws RangeError for invalid ISO date strings', () => {
      expect(() => formatIsoDate('2026-02-29')).toThrow(RangeError);
      expect(() => formatIsoDate('invalid')).toThrow(RangeError);
      expect(() => formatIsoDate('')).toThrow(RangeError);
    });
  });
});
