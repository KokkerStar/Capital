import { describe, expect, it } from 'vitest';
import { addMonths, daysInMonth, firstDayOf, isIsoMonth, monthOf } from './months';

describe('months', () => {
  describe('isIsoMonth', () => {
    it('accepts valid YYYY-MM strings and rejects invalid ones', () => {
      expect(isIsoMonth('2026-12')).toBe(true);
      expect(isIsoMonth('2026-13')).toBe(false);
      expect(isIsoMonth('2026-00')).toBe(false);
      expect(isIsoMonth('2026-1')).toBe(false);
      expect(isIsoMonth('abcd-ef')).toBe(false);
      expect(isIsoMonth('26-01')).toBe(false);
      expect(isIsoMonth('')).toBe(false);
    });
  });

  describe('addMonths', () => {
    it('adds and subtracts months across year boundaries', () => {
      expect(addMonths('2026-12', 1)).toBe('2027-01');
      expect(addMonths('2026-01', -1)).toBe('2025-12');
      expect(addMonths('2026-05', 24)).toBe('2028-05');
      expect(addMonths('2026-05', 0)).toBe('2026-05');
    });

    it('throws RangeError for invalid month or non-integer delta', () => {
      expect(() => addMonths('2026-13', 1)).toThrow(RangeError);
      expect(() => addMonths('2026-05', 1.5)).toThrow(RangeError);
    });
  });

  describe('daysInMonth', () => {
    it('returns exact day counts including leap-year rules', () => {
      expect(daysInMonth('2028-02')).toBe(29);
      expect(daysInMonth('2026-02')).toBe(28);
      expect(daysInMonth('1900-02')).toBe(28);
      expect(daysInMonth('2000-02')).toBe(29);
      expect(daysInMonth('2026-04')).toBe(30);
    });

    it('throws RangeError for invalid month', () => {
      expect(() => daysInMonth('2026-00')).toThrow(RangeError);
    });
  });

  describe('monthOf and firstDayOf', () => {
    it('extracts month from ISO date and builds first day of month', () => {
      expect(monthOf('2026-12-31')).toBe('2026-12');
      expect(firstDayOf('2027-01')).toBe('2027-01-01');
    });

    it('throws RangeError for invalid inputs', () => {
      expect(() => monthOf('2026-02-30')).toThrow(RangeError);
      expect(() => firstDayOf('2027-13')).toThrow(RangeError);
    });
  });
});
