import { compareIsoDate, isIsoDate, isLeapYear, type IsoDate } from '../shared/dates';
import { daysInMonth, firstDayOf, isIsoMonth, type IsoMonth } from '../shared/months';

export type BudgetPeriod = { kind: 'month'; month: IsoMonth } | { kind: 'year'; year: number };

function formatYear(year: number): string {
  if (!Number.isSafeInteger(year) || year < 0 || year > 9999) {
    throw new RangeError(`Invalid year: ${year}`);
  }
  return String(year).padStart(4, '0');
}

export function periodRange(period: BudgetPeriod): { start: IsoDate; end: IsoDate } {
  if (period.kind === 'month') {
    if (!isIsoMonth(period.month)) {
      throw new RangeError(`Invalid ISO month: ${period.month}`);
    }
    const lastDay = daysInMonth(period.month);
    return {
      start: firstDayOf(period.month),
      end: `${period.month}-${String(lastDay).padStart(2, '0')}`,
    };
  }

  const yearStr = formatYear(period.year);
  return {
    start: `${yearStr}-01-01`,
    end: `${yearStr}-12-31`,
  };
}

export function isInPeriod(date: IsoDate, period: BudgetPeriod): boolean {
  if (!isIsoDate(date)) {
    throw new RangeError(`Invalid ISO date: ${date}`);
  }
  const { start, end } = periodRange(period);
  return compareIsoDate(date, start) >= 0 && compareIsoDate(date, end) <= 0;
}

export function periodMonths(period: BudgetPeriod): IsoMonth[] {
  if (period.kind === 'month') {
    if (!isIsoMonth(period.month)) {
      throw new RangeError(`Invalid ISO month: ${period.month}`);
    }
    return [period.month];
  }

  const yearStr = formatYear(period.year);
  const months: IsoMonth[] = [];
  for (let month = 1; month <= 12; month++) {
    months.push(`${yearStr}-${String(month).padStart(2, '0')}`);
  }
  return months;
}

export function periodDays(
  period: BudgetPeriod,
  today: IsoDate,
): { total: number; elapsed: number } {
  if (!isIsoDate(today)) {
    throw new RangeError(`Invalid ISO date: ${today}`);
  }

  const { start, end } = periodRange(period);
  const total =
    period.kind === 'month' ? daysInMonth(period.month) : isLeapYear(period.year) ? 366 : 365;

  if (compareIsoDate(today, start) < 0) {
    return { total, elapsed: 0 };
  }
  if (compareIsoDate(today, end) >= 0) {
    return { total, elapsed: total };
  }

  const day = Number(today.slice(8, 10));
  if (period.kind === 'month') {
    return { total, elapsed: day };
  }

  const yearStr = formatYear(period.year);
  const todayMonth = Number(today.slice(5, 7));
  let elapsed = day;
  for (let month = 1; month < todayMonth; month++) {
    elapsed += daysInMonth(`${yearStr}-${String(month).padStart(2, '0')}`);
  }
  return { total, elapsed };
}
