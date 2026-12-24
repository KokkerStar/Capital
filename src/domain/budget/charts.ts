import { sumMinor } from '../shared/money';
import type { IsoMonth } from '../shared/months';
import { effectiveDate } from './ledger';
import type { CategoryPerformance } from './performance';
import { periodMonths } from './period';
import type {
  BudgetCategory,
  BudgetKind,
  BudgetPlanEntry,
  BudgetSettings,
  Transaction,
} from './types';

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

export interface MonthlyAmounts {
  month: IsoMonth;
  tracked: Record<BudgetKind, number>;
  budget: Record<BudgetKind, number>;
}

/** Wykonanie (po dacie efektywnej) i plan każdego rodzaju w 12 miesiącach roku. */
export function monthlyPerformance(input: {
  categories: readonly BudgetCategory[];
  planEntries: readonly BudgetPlanEntry[];
  transactions: readonly Transaction[];
  year: number;
  shift: BudgetSettings['lateIncomeShift'];
}): MonthlyAmounts[] {
  const months = periodMonths({ kind: 'year', year: input.year }).map<MonthlyAmounts>((month) => ({
    month,
    tracked: { income: 0, expense: 0, savings: 0 },
    budget: { income: 0, expense: 0, savings: 0 },
  }));
  const byMonth = new Map(months.map((row) => [row.month, row]));
  const kindById = new Map(input.categories.map((category) => [category.id, category.kind]));

  for (const tx of input.transactions) {
    const row = byMonth.get(effectiveDate(tx, input.shift).slice(0, 7));
    if (row) {
      row.tracked[tx.kind] = sumMinor([row.tracked[tx.kind], tx.amountMinor]);
    }
  }
  for (const entry of input.planEntries) {
    const row = byMonth.get(entry.month);
    const kind = kindById.get(entry.categoryId);
    if (row && kind) {
      row.budget[kind] = sumMinor([row.budget[kind], entry.amountMinor]);
    }
  }

  return months;
}
