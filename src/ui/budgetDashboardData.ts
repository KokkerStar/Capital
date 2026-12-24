import {
  categoryPerformance,
  monthlyPerformance,
  periodDays,
  periodTotals,
  ratioBp,
  savingsRateBp,
  sortByPerformance,
  sumMinor,
  topCategories,
  type BudgetCategory,
  type BudgetKind,
  type BudgetPeriod,
  type BudgetPlanEntry,
  type BudgetSettings,
  type CategoryPerformance,
  type IsoDate,
  type MonthlyAmounts,
  type PeriodTotals,
  type Transaction,
} from '../domain';
import { budgetTexts } from './texts';

const KINDS: readonly BudgetKind[] = ['income', 'expense', 'savings'];

export interface DashboardRow extends CategoryPerformance {
  name: string;
  archived: boolean;
  /** Plan − wykonanie; ujemne = ponad plan. */
  toPlanMinor: number;
}

export interface DashboardSlice {
  id: string;
  label: string;
  amountMinor: number;
  color: string;
}

/** Odcień rodzaju dla kolejnych kategorii; „Pozostałe” są szare (D36). */
function sliceColor(kind: BudgetKind, id: string, index: number): string {
  return id === 'other' ? 'var(--chart-other)' : `var(--chart-${kind}-${index + 1})`;
}

export interface DashboardSection {
  kind: BudgetKind;
  rows: DashboardRow[];
  trackedMinor: number;
  budgetMinor: number;
  complBp: number | null;
  remainingMinor: number;
  excessMinor: number;
  toPlanMinor: number;
  /** 5 największych kategorii i „Pozostałe”, liczone wg `slicesBy`. */
  slices: DashboardSlice[];
}

export interface BudgetDashboard {
  totals: PeriodTotals;
  savingsRateBp: number | null;
  days: { total: number; elapsed: number };
  sections: DashboardSection[];
  /** Bez wykonania w okresie pierścienie pokazują podział planu (D38). */
  slicesBy: 'tracked' | 'budget';
  year: number;
  /** Cały rok, niezależnie od wybranego miesiąca. */
  months: MonthlyAmounts[];
}

export function buildBudgetDashboard(input: {
  categories: readonly BudgetCategory[];
  planEntries: readonly BudgetPlanEntry[];
  transactions: readonly Transaction[];
  period: BudgetPeriod;
  settings: BudgetSettings;
  today: IsoDate;
}): BudgetDashboard {
  const { categories, planEntries, transactions, period, settings, today } = input;
  const shift = settings.lateIncomeShift;
  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const performance = categoryPerformance({
    categories,
    planEntries,
    transactions,
    period,
    shift,
  });
  const year = period.kind === 'year' ? period.year : Number(period.month.slice(0, 4));
  const totals = periodTotals(transactions, period, shift);

  const slicesBy = performance.some((row) => row.trackedMinor > 0) ? 'tracked' : 'budget';

  const sections = KINDS.map<DashboardSection>((kind) => {
    const rows = sortByPerformance(
      performance.filter(
        (row) => row.kind === kind && (row.trackedMinor !== 0 || row.budgetMinor !== 0),
      ),
    ).map((row) => {
      const category = categoryById.get(row.categoryId);
      return {
        ...row,
        name: category?.name ?? budgetTexts.txUnknownCategory,
        archived: category?.archived ?? false,
        toPlanMinor: row.budgetMinor - row.trackedMinor,
      };
    });
    const trackedMinor = sumMinor(rows.map((r) => r.trackedMinor));
    const budgetMinor = sumMinor(rows.map((r) => r.budgetMinor));
    return {
      kind,
      rows,
      trackedMinor,
      budgetMinor,
      complBp: ratioBp(trackedMinor, budgetMinor),
      remainingMinor: sumMinor(rows.map((r) => r.remainingMinor)),
      excessMinor: sumMinor(rows.map((r) => r.excessMinor)),
      toPlanMinor: budgetMinor - trackedMinor,
      slices: topCategories(rows, kind, { by: slicesBy }).map((slice, index) => ({
        id: slice.categoryId,
        label:
          slice.categoryId === 'other'
            ? budgetTexts.dashOther
            : (categoryById.get(slice.categoryId)?.name ?? budgetTexts.txUnknownCategory),
        amountMinor: slice.amountMinor,
        color: sliceColor(kind, slice.categoryId, index),
      })),
    };
  });

  return {
    totals,
    savingsRateBp: savingsRateBp(totals, settings.savingsRateMode),
    days: periodDays(period, today),
    sections,
    slicesBy,
    year,
    months: monthlyPerformance({ categories, planEntries, transactions, year, shift }),
  };
}
