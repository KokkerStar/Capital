import { isIsoMonth, type IsoMonth } from '../shared/months';

/** Styczeń roku startowego: najwcześniejszy miesiąc, do którego da się cofnąć w Budżecie (D33). */
export function firstBudgetMonth(startYear: number): IsoMonth {
  const month = `${String(startYear).padStart(4, '0')}-01`;
  if (!isIsoMonth(month)) {
    throw new RangeError(`Invalid budget start year: ${startYear}`);
  }
  return month;
}

/** Miesiąc bez zmian albo styczeń roku startowego, gdy wypada przed nim. */
export function clampToStartYear(month: IsoMonth, startYear: number): IsoMonth {
  if (!isIsoMonth(month)) {
    throw new RangeError(`Invalid ISO month: ${month}`);
  }
  const first = firstBudgetMonth(startYear);
  return month < first ? first : month;
}
