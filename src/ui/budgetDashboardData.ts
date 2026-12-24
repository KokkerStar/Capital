import {
  apportion,
  categoryPerformance,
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
  type PeriodTotals,
  type Transaction,
} from '../domain';
import { budgetTexts } from './texts';

const KINDS: readonly BudgetKind[] = ['income', 'expense', 'savings'];

/** Kolory wycinków po kolejności (sloty 1–5 palety referencyjnej, zwalidowane: CVD, jasność). */
export const SLICE_COLORS: readonly string[] = [
  '#257de0',
  '#f47230',
  '#00b894',
  '#f2a600',
  '#ee7fac',
];
/** Kolor „Pozostałych”: neutralny szary, poza paletą kategorii. */
export const OTHER_COLOR = '#8c8c8c';

/**
 * Kolor do narysowania wycinka: slot palety jako zmienna CSS `--chart-N` (motyw ciemny ma
 * własne stopnie, T23), z kolorem jasnym jako wartością zapasową. Inne kolory bez zmian.
 */
export function sliceFill(color: string): string {
  const slot = SLICE_COLORS.indexOf(color);
  return slot === -1 ? color : `var(--chart-${slot + 1}, ${color})`;
}

export interface DashboardRow extends CategoryPerformance {
  name: string;
  archived: boolean;
}

export interface DashboardSection {
  kind: BudgetKind;
  rows: DashboardRow[];
  trackedMinor: number;
  budgetMinor: number;
  complBp: number | null;
  remainingMinor: number;
  excessMinor: number;
}

export interface DashboardSlice {
  id: string;
  label: string;
  amountMinor: number;
  shareBp: number;
  color: string;
}

export interface BudgetDashboard {
  totals: PeriodTotals;
  savingsRateBp: number | null;
  days: { total: number; elapsed: number };
  sections: DashboardSection[];
  charts: { kind: BudgetKind; slices: DashboardSlice[] }[];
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
    };
  });

  const charts = KINDS.map((kind) => {
    const top = topCategories(performance, kind);
    const shares = apportion(
      top.map((s) => s.amountMinor),
      10_000,
    );
    let colorIndex = 0;
    const slices = top.map<DashboardSlice>((slice, index) => {
      const isOther = slice.categoryId === 'other';
      const color = isOther ? OTHER_COLOR : (SLICE_COLORS[colorIndex++] ?? OTHER_COLOR);
      return {
        id: slice.categoryId,
        label: isOther
          ? budgetTexts.dashOther
          : (categoryById.get(slice.categoryId)?.name ?? budgetTexts.txUnknownCategory),
        amountMinor: slice.amountMinor,
        shareBp: shares[index] ?? 0,
        color,
      };
    });
    return { kind, slices };
  });

  return {
    totals,
    savingsRateBp: savingsRateBp(totals, settings.savingsRateMode),
    days: periodDays(period, today),
    sections,
    charts,
  };
}
