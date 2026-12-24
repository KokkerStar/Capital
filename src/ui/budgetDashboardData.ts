import {
  categoryPerformance,
  periodDays,
  periodTotals,
  ratioBp,
  savingsRateBp,
  sortByPerformance,
  sumMinor,
  type BudgetCategory,
  type BudgetKind,
  type BudgetPeriod,
  type BudgetPlanEntry,
  type BudgetSettings,
  type CategoryPerformance,
  type IsoDate,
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

export interface DashboardSection {
  kind: BudgetKind;
  rows: DashboardRow[];
  trackedMinor: number;
  budgetMinor: number;
  complBp: number | null;
  remainingMinor: number;
  excessMinor: number;
  toPlanMinor: number;
}

export interface BudgetDashboard {
  totals: PeriodTotals;
  savingsRateBp: number | null;
  days: { total: number; elapsed: number };
  sections: DashboardSection[];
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
  const totals = periodTotals(transactions, period, shift);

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
    };
  });

  return {
    totals,
    savingsRateBp: savingsRateBp(totals, settings.savingsRateMode),
    days: periodDays(period, today),
    sections,
  };
}
