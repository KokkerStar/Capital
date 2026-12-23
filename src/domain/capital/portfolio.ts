import { apportion } from '../shared/apportion';
import { compareIsoDate, type IsoDate } from '../shared/dates';
import { sumMinor, type CurrencyCode } from '../shared/money';
import type { AssetClass, Holding, Valuation } from './types';

const TOTAL_BASIS_POINTS = 10000;

export function latestValuation(
  valuations: readonly Valuation[],
  holdingId: string,
): Valuation | undefined {
  let latest: Valuation | undefined;

  for (const valuation of valuations) {
    if (valuation.holdingId !== holdingId) {
      continue;
    }

    if (latest === undefined) {
      latest = valuation;
      continue;
    }

    const dateCmp = compareIsoDate(valuation.date, latest.date);
    if (dateCmp > 0) {
      latest = valuation;
    } else if (dateCmp === 0 && valuation.createdAt >= latest.createdAt) {
      latest = valuation;
    }
  }

  return latest;
}

export interface HoldingSlice {
  holdingId: string;
  name: string;
  valueMinor: number;
  shareBp: number;
  inChart: boolean;
}

export interface ClassSlice {
  assetClassId: string;
  name: string;
  color: string;
  valueMinor: number;
  chartValueMinor: number;
  shareBp: number;
  inChart: boolean;
  holdings: HoldingSlice[];
}

export interface UnvaluedHolding {
  holdingId: string;
  name: string;
}

export interface PortfolioSnapshot {
  currency: CurrencyCode;
  totalMinor: number;
  chartTotalMinor: number;
  lastValuationDate: IsoDate | null;
  classes: ClassSlice[];
  unvaluedHoldings: UnvaluedHolding[];
  hasNegative: boolean;
}

export function buildPortfolioSnapshot(input: {
  assetClasses: readonly AssetClass[];
  holdings: readonly Holding[];
  valuations: readonly Valuation[];
  currency: CurrencyCode;
}): PortfolioSnapshot {
  const activeClasses = input.assetClasses
    .filter((assetClass) => !assetClass.archived)
    .sort((a, b) => a.order - b.order);

  const holdingsByClass = new Map<string, Holding[]>();
  for (const assetClass of activeClasses) {
    holdingsByClass.set(assetClass.id, []);
  }

  for (const holding of input.holdings) {
    if (holding.archived) {
      continue;
    }
    const bucket = holdingsByClass.get(holding.assetClassId);
    if (bucket) {
      bucket.push(holding);
    }
  }

  const unvaluedHoldings: UnvaluedHolding[] = [];
  const allValuedAmounts: number[] = [];
  const positiveHoldingWeights: number[] = [];
  const positiveHoldingRefs: HoldingSlice[] = [];
  let lastValuationDate: IsoDate | null = null;
  let hasNegative = false;

  const classes: ClassSlice[] = activeClasses.map((assetClass) => {
    const classHoldings = (holdingsByClass.get(assetClass.id) ?? []).sort(
      (a, b) => a.order - b.order,
    );

    const valuedAmounts: number[] = [];
    const positiveAmounts: number[] = [];
    const holdingSlices: HoldingSlice[] = [];

    for (const holding of classHoldings) {
      const latest = latestValuation(input.valuations, holding.id);
      if (latest === undefined) {
        unvaluedHoldings.push({ holdingId: holding.id, name: holding.name });
        continue;
      }

      if (latest.currency !== input.currency) {
        throw new RangeError(
          `Valuation currency ${latest.currency} does not match portfolio currency ${input.currency}`,
        );
      }

      const valueMinor = latest.amountMinor;
      valuedAmounts.push(valueMinor);
      allValuedAmounts.push(valueMinor);

      if (valueMinor < 0) {
        hasNegative = true;
      }

      if (lastValuationDate === null || compareIsoDate(latest.date, lastValuationDate) > 0) {
        lastValuationDate = latest.date;
      }

      const slice: HoldingSlice = {
        holdingId: holding.id,
        name: holding.name,
        valueMinor,
        shareBp: 0,
        inChart: valueMinor > 0,
      };
      holdingSlices.push(slice);

      if (valueMinor > 0) {
        positiveAmounts.push(valueMinor);
        positiveHoldingWeights.push(valueMinor);
        positiveHoldingRefs.push(slice);
      }
    }

    const classValueMinor = sumMinor(valuedAmounts);
    const chartValueMinor = sumMinor(positiveAmounts);

    return {
      assetClassId: assetClass.id,
      name: assetClass.name,
      color: assetClass.color,
      valueMinor: classValueMinor,
      chartValueMinor,
      shareBp: 0,
      inChart: chartValueMinor > 0,
      holdings: holdingSlices,
    };
  });

  const totalMinor = sumMinor(allValuedAmounts);
  const chartTotalMinor = sumMinor(positiveHoldingWeights);

  if (chartTotalMinor > 0) {
    const holdingShares = apportion(positiveHoldingWeights, TOTAL_BASIS_POINTS);
    for (let i = 0; i < positiveHoldingRefs.length; i++) {
      const ref = positiveHoldingRefs[i];
      const share = holdingShares[i];
      if (ref && share !== undefined) {
        ref.shareBp = share;
      }
    }

    for (const cls of classes) {
      cls.shareBp = cls.holdings.reduce((sum, h) => sum + h.shareBp, 0);
    }
  }

  return {
    currency: input.currency,
    totalMinor,
    chartTotalMinor,
    lastValuationDate,
    classes,
    unvaluedHoldings,
    hasNegative,
  };
}
