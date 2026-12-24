import { addMonths, firstDayOf, monthOf, type CapitalHistoryPoint, type IsoDate } from '../domain';

const MAX_DATE_TICKS = 5;
const TARGET_VALUE_STEPS = 4;
/** Najmniejszy zakres osi względem wartości: drobna zmiana nie może wyglądać jak skok. */
const MIN_RELATIVE_SPAN = 0.02;

export function toTime(date: IsoDate): number {
  return Date.parse(`${date}T00:00:00Z`);
}

/** Równo oddalone początki miesięcy; przy krótkiej historii pierwszy i ostatni dzień. */
export function dateTicks(first: IsoDate, last: IsoDate): IsoDate[] {
  const starts: IsoDate[] = [];
  for (let month = monthOf(first); firstDayOf(month) <= last; month = addMonths(month, 1)) {
    if (firstDayOf(month) >= first) {
      starts.push(firstDayOf(month));
    }
  }
  if (starts.length < 3) {
    return [first, last];
  }
  const stride = [1, 2, 3, 6].find((step) => starts.length / step <= MAX_DATE_TICKS);
  const yearStep = Math.ceil(starts.length / 12 / MAX_DATE_TICKS);
  return starts.filter((date) =>
    stride
      ? (Number(date.slice(5, 7)) - 1) % stride === 0
      : date.slice(5, 7) === '01' && Number(date.slice(0, 4)) % yearStep === 0,
  );
}

/** Okrągłe wartości osi obejmujące wszystkie punkty; oś nie musi zaczynać się od zera. */
export function valueTicks(points: readonly CapitalHistoryPoint[]): number[] {
  const values = points.map((point) => point.totalMinor);
  let min = Math.min(...values);
  let max = Math.max(...values);
  const minSpan = Math.max(Math.abs(min), Math.abs(max), 100) * MIN_RELATIVE_SPAN;
  if (max - min < minSpan) {
    const middle = (min + max) / 2;
    min = middle - minSpan / 2;
    max = middle + minSpan / 2;
  }
  const rough = (max - min) / TARGET_VALUE_STEPS;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = ([1, 2, 5].find((factor) => factor * power >= rough) ?? 10) * power;
  const from = Math.floor(min / step);
  const to = Math.ceil(max / step);
  return Array.from({ length: to - from + 1 }, (_, i) => (from + i) * step);
}
