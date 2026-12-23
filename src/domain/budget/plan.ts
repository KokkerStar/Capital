import { sumMinor } from '../shared/money';
import { periodMonths, type BudgetPeriod } from './period';
import type { BudgetCategory, BudgetKind, BudgetPlanEntry } from './types';

export type MonthArray = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

export interface PlanTotals {
  months: MonthArray;
  total: number;
}

function toMonthArray(buckets: readonly number[][]): MonthArray {
  return [
    sumMinor(buckets[0] ?? []),
    sumMinor(buckets[1] ?? []),
    sumMinor(buckets[2] ?? []),
    sumMinor(buckets[3] ?? []),
    sumMinor(buckets[4] ?? []),
    sumMinor(buckets[5] ?? []),
    sumMinor(buckets[6] ?? []),
    sumMinor(buckets[7] ?? []),
    sumMinor(buckets[8] ?? []),
    sumMinor(buckets[9] ?? []),
    sumMinor(buckets[10] ?? []),
    sumMinor(buckets[11] ?? []),
  ];
}

function buildPlanTotals(
  entries: readonly BudgetPlanEntry[],
  year: number,
  predicate: (entry: BudgetPlanEntry) => boolean,
): PlanTotals {
  const yearMonths = periodMonths({ kind: 'year', year });
  const monthIndex = new Map<string, number>();
  for (let i = 0; i < yearMonths.length; i++) {
    const month = yearMonths[i];
    if (month !== undefined) {
      monthIndex.set(month, i);
    }
  }

  const buckets: number[][] = Array.from({ length: 12 }, () => []);
  for (const entry of entries) {
    if (!predicate(entry)) {
      continue;
    }
    const idx = monthIndex.get(entry.month);
    if (idx !== undefined) {
      buckets[idx]?.push(entry.amountMinor);
    }
  }

  const months = toMonthArray(buckets);
  return {
    months,
    total: sumMinor(months),
  };
}

export function planRowTotals(
  entries: readonly BudgetPlanEntry[],
  categoryId: string,
  year: number,
): PlanTotals {
  return buildPlanTotals(entries, year, (entry) => entry.categoryId === categoryId);
}

export function planSectionTotals(
  entries: readonly BudgetPlanEntry[],
  categories: readonly BudgetCategory[],
  kind: BudgetKind,
  year: number,
): PlanTotals {
  const categoryIds = new Set<string>();
  for (const category of categories) {
    if (category.kind === kind) {
      categoryIds.add(category.id);
    }
  }

  return buildPlanTotals(entries, year, (entry) => categoryIds.has(entry.categoryId));
}

export function toBeAllocated(
  entries: readonly BudgetPlanEntry[],
  categories: readonly BudgetCategory[],
  year: number,
): PlanTotals {
  const income = planSectionTotals(entries, categories, 'income', year);
  const expense = planSectionTotals(entries, categories, 'expense', year);
  const savings = planSectionTotals(entries, categories, 'savings', year);

  const buckets: number[][] = [];
  for (let i = 0; i < 12; i++) {
    buckets.push([income.months[i] ?? 0, -(expense.months[i] ?? 0), -(savings.months[i] ?? 0)]);
  }

  const months = toMonthArray(buckets);
  return {
    months,
    total: sumMinor(months),
  };
}

export function planAmount(
  entries: readonly BudgetPlanEntry[],
  categoryId: string,
  period: BudgetPeriod,
): number {
  const months = new Set(periodMonths(period));
  const amounts: number[] = [];
  for (const entry of entries) {
    if (entry.categoryId === categoryId && months.has(entry.month)) {
      amounts.push(entry.amountMinor);
    }
  }
  return sumMinor(amounts);
}
