import { isIsoDate, type IsoDate } from '../shared/dates';
import type { BudgetSettings } from './types';

export function defaultBudgetSettings(today: IsoDate): BudgetSettings {
  if (!isIsoDate(today)) {
    throw new RangeError(`Invalid ISO date: ${today}`);
  }

  return {
    budgetStartYear: Number(today.slice(0, 4)),
    lateIncomeShift: { enabled: false, fromDay: 25 },
    savingsRateMode: 'allocated',
  };
}
