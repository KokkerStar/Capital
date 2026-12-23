import { sumMinor } from '../shared/money';
import type { CategoryPerformance } from './performance';
import type { BudgetKind } from './types';

export type ChartSlice =
  { categoryId: string; amountMinor: number } | { categoryId: 'other'; amountMinor: number };

function compareStrings(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

export function topCategories(
  rows: readonly CategoryPerformance[],
  kind: BudgetKind,
  opts?: { limit?: number; by?: 'tracked' | 'budget' },
): ChartSlice[] {
  const limit = opts?.limit ?? 5;
  const by = opts?.by ?? 'tracked';

  if (!Number.isSafeInteger(limit) || limit < 0) {
    throw new RangeError(`Limit must be a non-negative safe integer: ${limit}`);
  }

  const getAmount = (row: CategoryPerformance): number =>
    by === 'budget' ? row.budgetMinor : row.trackedMinor;

  const filtered = rows
    .filter((row) => row.kind === kind && getAmount(row) > 0)
    .sort((a, b) => {
      const amountDiff = getAmount(b) - getAmount(a);
      if (amountDiff !== 0) {
        return amountDiff;
      }
      if (a.order !== b.order) {
        return a.order - b.order;
      }
      return compareStrings(a.categoryId, b.categoryId);
    });

  const slices: ChartSlice[] = filtered.slice(0, limit).map((row) => ({
    categoryId: row.categoryId,
    amountMinor: getAmount(row),
  }));

  if (filtered.length > limit) {
    const restAmount = sumMinor(filtered.slice(limit).map(getAmount));
    if (restAmount > 0) {
      slices.push({ categoryId: 'other', amountMinor: restAmount });
    }
  }

  return slices;
}

export function sortByPerformance(rows: readonly CategoryPerformance[]): CategoryPerformance[] {
  return [...rows].sort((a, b) => {
    if (b.trackedMinor !== a.trackedMinor) {
      return b.trackedMinor - a.trackedMinor;
    }
    if (b.budgetMinor !== a.budgetMinor) {
      return b.budgetMinor - a.budgetMinor;
    }
    if (a.order !== b.order) {
      return a.order - b.order;
    }
    return compareStrings(a.categoryId, b.categoryId);
  });
}
