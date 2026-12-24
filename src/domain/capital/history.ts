import { compareIsoDate, type IsoDate } from '../shared/dates';
import { sumMinor, type CurrencyCode } from '../shared/money';
import type { AssetClass, Holding, Valuation } from './types';

export interface CapitalHistoryPoint {
  date: IsoDate;
  totalMinor: number;
}

/**
 * Kapitał netto na każdy dzień z wyceną (D39). Pozycja liczy się od swojej pierwszej wyceny,
 * a między wycenami zachowuje ostatnią wartość. Zakres pozycji jest taki jak w
 * `buildPortfolioSnapshot`, więc ostatni punkt równa się bieżącemu kapitałowi netto.
 */
export function buildCapitalHistory(input: {
  assetClasses: readonly AssetClass[];
  holdings: readonly Holding[];
  valuations: readonly Valuation[];
  currency: CurrencyCode;
}): CapitalHistoryPoint[] {
  const activeClassIds = new Set(
    input.assetClasses.filter((cls) => !cls.archived).map((cls) => cls.id),
  );
  const activeHoldingIds = new Set(
    input.holdings
      .filter((holding) => !holding.archived && activeClassIds.has(holding.assetClassId))
      .map((holding) => holding.id),
  );
  const ordered = input.valuations
    .filter((valuation) => activeHoldingIds.has(valuation.holdingId))
    .sort(
      (a, b) =>
        compareIsoDate(a.date, b.date) ||
        (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0),
    );

  const current = new Map<string, number>();
  const points: CapitalHistoryPoint[] = [];
  let totalMinor = 0;

  for (const { holdingId, date, amountMinor, currency } of ordered) {
    if (currency !== input.currency) {
      throw new RangeError(
        `Valuation currency ${currency} does not match portfolio currency ${input.currency}`,
      );
    }
    totalMinor = sumMinor([totalMinor, amountMinor, -(current.get(holdingId) ?? 0)]);
    current.set(holdingId, amountMinor);

    const last = points.at(-1);
    if (last?.date === date) {
      last.totalMinor = totalMinor;
    } else {
      points.push({ date, totalMinor });
    }
  }

  return points;
}
