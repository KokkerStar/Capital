import { isIsoDate, isLeapYear, type IsoDate } from './dates';

export type IsoMonth = string;

const ISO_MONTH_RE = /^(\d{4})-(\d{2})$/;
const DAYS_IN_MONTH = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function isIsoMonth(value: string): boolean {
  const match = ISO_MONTH_RE.exec(value);
  if (!match) {
    return false;
  }

  const month = Number(match[2]);
  return month >= 1 && month <= 12;
}

export function monthOf(date: IsoDate): IsoMonth {
  if (!isIsoDate(date)) {
    throw new RangeError(`Invalid ISO date: ${date}`);
  }
  return date.slice(0, 7);
}

export function addMonths(month: IsoMonth, delta: number): IsoMonth {
  if (!isIsoMonth(month)) {
    throw new RangeError(`Invalid ISO month: ${month}`);
  }
  if (!Number.isSafeInteger(delta)) {
    throw new RangeError(`Month delta must be a safe integer: ${delta}`);
  }

  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5, 7));
  const totalMonths = year * 12 + (monthNumber - 1) + delta;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (((totalMonths % 12) + 12) % 12) + 1;

  if (targetYear < 0 || targetYear > 9999) {
    throw new RangeError(`Resulting year out of ISO range: ${targetYear}`);
  }

  return `${String(targetYear).padStart(4, '0')}-${String(targetMonth).padStart(2, '0')}`;
}

export function daysInMonth(month: IsoMonth): number {
  if (!isIsoMonth(month)) {
    throw new RangeError(`Invalid ISO month: ${month}`);
  }

  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5, 7));
  if (monthNumber === 2 && isLeapYear(year)) {
    return 29;
  }
  return DAYS_IN_MONTH[monthNumber] ?? 0;
}

export function firstDayOf(month: IsoMonth): IsoDate {
  if (!isIsoMonth(month)) {
    throw new RangeError(`Invalid ISO month: ${month}`);
  }
  return `${month}-01`;
}
