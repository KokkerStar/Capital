import { describe, expect, it } from 'vitest';
import { clampToStartYear, firstBudgetMonth } from './startYear';

describe('budget start year', () => {
  it('starts in January of the start year', () => {
    expect(firstBudgetMonth(2026)).toBe('2026-01');
    expect(() => firstBudgetMonth(Number.NaN)).toThrow(RangeError);
  });

  it('moves only months before the start year', () => {
    expect(clampToStartYear('2025-12', 2026)).toBe('2026-01');
    expect(clampToStartYear('2026-01', 2026)).toBe('2026-01');
    expect(clampToStartYear('2026-12', 2026)).toBe('2026-12');
    expect(clampToStartYear('2026-12', 2028)).toBe('2028-01');
    expect(() => clampToStartYear('2026-13', 2026)).toThrow(RangeError);
  });
});
