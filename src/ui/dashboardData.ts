import type { PortfolioSnapshot } from '../domain';

export type AllocationMode = 'classes' | 'holdings';

export interface AllocationRow {
  id: string;
  name: string;
  color: string;
  valueMinor: number;
  chartValueMinor: number;
  shareBp: number;
  inChart: boolean;
}

export function toAllocationRows(
  snapshot: PortfolioSnapshot,
  mode: AllocationMode,
): AllocationRow[] {
  if (mode === 'classes') {
    return snapshot.classes.map((cls) => ({
      id: cls.assetClassId,
      name: cls.name,
      color: cls.color,
      valueMinor: cls.valueMinor,
      chartValueMinor: cls.chartValueMinor,
      shareBp: cls.shareBp,
      inChart: cls.inChart,
    }));
  }

  const rows: AllocationRow[] = [];
  for (const cls of snapshot.classes) {
    for (const holding of cls.holdings) {
      if (!holding.inChart) {
        continue;
      }
      rows.push({
        id: holding.holdingId,
        name: holding.name,
        color: cls.color,
        valueMinor: holding.valueMinor,
        chartValueMinor: holding.valueMinor > 0 ? holding.valueMinor : 0,
        shareBp: holding.shareBp,
        inChart: holding.inChart,
      });
    }
  }
  return rows;
}
