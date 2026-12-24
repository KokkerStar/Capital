import {
  periodMonths,
  planRowTotals,
  planSectionTotals,
  toBeAllocated,
  type BudgetCategory,
  type BudgetKind,
  type BudgetPlanEntry,
  type IsoMonth,
  type MonthArray,
  type PlanTotals,
} from '../domain';

export interface PlanGridRow {
  category: BudgetCategory;
  months: MonthArray;
  total: number;
  readOnly: boolean;
}

export interface PlanGridSection {
  kind: BudgetKind;
  rows: PlanGridRow[];
  totals: PlanTotals;
}

export interface PlanGrid {
  year: number;
  months: IsoMonth[];
  sections: [PlanGridSection, PlanGridSection, PlanGridSection];
  toBeAllocated: PlanTotals;
}

/**
 * Dane siatki planu na rok (T14). Kategorie w kolejności z `listBudgetCategories` (z archiwalnymi).
 * Zarchiwizowana kategoria pojawia się tylko z wpisem w danym roku (D15) i jest tylko do odczytu.
 * Sumy liczą funkcje domeny (`planRowTotals`, `planSectionTotals`, `toBeAllocated`).
 */
export function buildPlanGrid(
  categories: readonly BudgetCategory[],
  entries: readonly BudgetPlanEntry[],
  year: number,
): PlanGrid {
  const months = periodMonths({ kind: 'year', year });
  const monthSet = new Set<string>(months);
  const yearEntries = entries.filter((entry) => monthSet.has(entry.month));
  const withEntries = new Set(yearEntries.map((entry) => entry.categoryId));
  const visible = categories.filter(
    (category) => !category.archived || withEntries.has(category.id),
  );

  const section = (kind: BudgetKind): PlanGridSection => ({
    kind,
    rows: visible
      .filter((category) => category.kind === kind)
      .map((category) => {
        const totals = planRowTotals(yearEntries, category.id, year);
        return {
          category,
          months: totals.months,
          total: totals.total,
          readOnly: category.archived,
        };
      }),
    totals: planSectionTotals(yearEntries, visible, kind, year),
  });

  return {
    year,
    months,
    sections: [section('income'), section('expense'), section('savings')],
    toBeAllocated: toBeAllocated(yearEntries, visible, year),
  };
}
