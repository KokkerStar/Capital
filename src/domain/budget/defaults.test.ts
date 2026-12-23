import { describe, expect, it } from 'vitest';
import { defaultBudgetSettings } from './defaults';

describe('defaultBudgetSettings', () => {
  it('derives budgetStartYear from today and sets default shift and savings rate mode', () => {
    expect(defaultBudgetSettings('2026-12-23')).toEqual({
      budgetStartYear: 2026,
      lateIncomeShift: { enabled: false, fromDay: 25 },
      savingsRateMode: 'allocated',
    });
  });

  it('throws RangeError for an invalid ISO date', () => {
    expect(() => defaultBudgetSettings('2026-02-30')).toThrow(RangeError);
  });
});
