import { describe, expect, it } from 'vitest';
import {
  periodDays,
  type BudgetCategory,
  type BudgetKind,
  type BudgetPlanEntry,
  type BudgetSettings,
  type Transaction,
} from '../domain';
import { buildBudgetDashboard, OTHER_COLOR, SLICE_COLORS, sliceFill } from './budgetDashboardData';

const TS = '2026-01-01T00:00:00.000Z';
const SETTINGS: BudgetSettings = {
  budgetStartYear: 2026,
  lateIncomeShift: { enabled: false, fromDay: 25 },
  savingsRateMode: 'allocated',
};

function cat(id: string, kind: BudgetKind, order = 0, archived = false): BudgetCategory {
  return { id, kind, name: id, order, archived, createdAt: TS, updatedAt: TS };
}

function plan(categoryId: string, month: string, amountMinor: number): BudgetPlanEntry {
  return {
    id: `${categoryId}-${month}`,
    categoryId,
    month,
    amountMinor,
    currency: 'PLN',
    createdAt: TS,
    updatedAt: TS,
  };
}

let seq = 0;
function tx(date: string, kind: BudgetKind, categoryId: string, amountMinor: number): Transaction {
  seq += 1;
  return {
    id: `t${seq}`,
    date,
    kind,
    categoryId,
    amountMinor,
    currency: 'PLN',
    createdAt: TS,
    updatedAt: TS,
  };
}

const categories = [
  cat('Wpływ A', 'income'),
  cat('Wydatek B', 'expense', 0),
  cat('Wydatek C', 'expense', 1),
  cat('Oszczędność C', 'savings'),
];
const planEntries = [
  plan('Wpływ A', '2026-12', 500_000),
  plan('Wydatek B', '2026-12', 100_000),
  plan('Wydatek C', '2026-12', 50_000),
  plan('Oszczędność C', '2026-12', 100_000),
];
const transactions = [
  tx('2026-12-02', 'income', 'Wpływ A', 500_000),
  tx('2026-12-03', 'expense', 'Wydatek B', 120_000),
  tx('2026-12-04', 'expense', 'Wydatek C', 20_000),
  tx('2026-12-05', 'savings', 'Oszczędność C', 100_000),
];

function build(overrides: Partial<Parameters<typeof buildBudgetDashboard>[0]> = {}) {
  return buildBudgetDashboard({
    categories,
    planEntries,
    transactions,
    period: { kind: 'month', month: '2026-12' },
    settings: SETTINGS,
    today: '2026-12-24',
    ...overrides,
  });
}

describe('buildBudgetDashboard', () => {
  it('computes totals, sections and savings rate for a month', () => {
    const view = build();

    expect(view.totals).toEqual({
      incomeMinor: 500_000,
      expenseMinor: 140_000,
      savingsMinor: 100_000,
      balanceMinor: 260_000,
    });
    expect(view.savingsRateBp).toBe(2000);
    const expense = view.sections[1]!;
    expect(expense.kind).toBe('expense');
    expect(expense).toMatchObject({ trackedMinor: 140_000, budgetMinor: 150_000 });
    expect(expense.rows.map((r) => [r.name, r.complBp, r.remainingMinor, r.excessMinor])).toEqual([
      ['Wydatek B', 12_000, 0, 20_000],
      ['Wydatek C', 4_000, 30_000, 0],
    ]);
    expect(expense.remainingMinor).toBe(30_000);
    expect(expense.excessMinor).toBe(20_000);
  });

  it('sums the whole year across months', () => {
    const view = build({
      planEntries: [...planEntries, plan('Wydatek B', '2026-03', 40_000)],
      transactions: [...transactions, tx('2026-03-10', 'expense', 'Wydatek B', 30_000)],
      period: { kind: 'year', year: 2026 },
    });

    const expense = view.sections[1]!;
    expect(expense.trackedMinor).toBe(170_000);
    expect(expense.budgetMinor).toBe(190_000);
  });

  it('counts a late income in the next month when the shift is on', () => {
    const shifted = { ...SETTINGS, lateIncomeShift: { enabled: true, fromDay: 25 } };
    const late = [tx('2026-11-28', 'income', 'Wpływ A', 10_000)];

    const nov = build({
      transactions: late,
      settings: shifted,
      period: { kind: 'month', month: '2026-11' },
    });
    const dec = build({ transactions: late, settings: shifted });

    expect(nov.totals.incomeMinor).toBe(0);
    expect(dec.totals.incomeMinor).toBe(10_000);
  });

  it('builds 5 colored slices plus Pozostałe with shares summing to 10000', () => {
    const many = Array.from({ length: 7 }, (_, i) => cat(`Wydatek ${i}`, 'expense', i));
    const view = build({
      categories: many,
      planEntries: [],
      transactions: many.map((c, i) => tx('2026-12-10', 'expense', c.id, (i + 1) * 1_000)),
    });

    const slices = view.charts.find((c) => c.kind === 'expense')!.slices;
    expect(slices).toHaveLength(6);
    expect(slices.slice(0, 5).map((s) => s.color)).toEqual(SLICE_COLORS);
    expect(slices[5]).toMatchObject({
      id: 'other',
      label: 'Pozostałe',
      color: OTHER_COLOR,
      amountMinor: 3_000,
    });
    expect(slices.reduce((sum, s) => sum + s.shareBp, 0)).toBe(10_000);
  });

  it('has no savings rate without income and keeps empty sections', () => {
    const view = build({
      transactions: transactions.filter((t) => t.kind !== 'income'),
      planEntries: [],
    });

    expect(view.savingsRateBp).toBeNull();
    expect(view.sections.map((s) => s.kind)).toEqual(['income', 'expense', 'savings']);
    expect(view.sections[0]!.rows).toHaveLength(0);
    expect(view.charts[0]!.slices).toEqual([]);
  });

  it('reports days like periodDays for today inside, before and after the period', () => {
    for (const today of ['2026-12-24', '2026-11-01', '2027-01-05']) {
      expect(build({ today }).days).toEqual(periodDays({ kind: 'month', month: '2026-12' }, today));
    }
    expect(build().days).toEqual({ total: 31, elapsed: 24 });
  });

  it('shows an archived category only when it has data in the period', () => {
    const withArchived = [
      ...categories,
      cat('Wydatek Z', 'expense', 2, true),
      cat('Wydatek Y', 'expense', 3, true),
    ];
    const view = build({
      categories: withArchived,
      transactions: [...transactions, tx('2026-12-06', 'expense', 'Wydatek Z', 500)],
    });

    const names = view.sections[1]!.rows.map((r) => [r.name, r.archived]);
    expect(names).toContainEqual(['Wydatek Z', true]);
    expect(names.map(([n]) => n)).not.toContain('Wydatek Y');
  });
});

describe('sliceFill', () => {
  it('maps palette slots to theme variables with the light color as fallback', () => {
    expect(sliceFill(SLICE_COLORS[0]!)).toBe(`var(--chart-1, ${SLICE_COLORS[0]})`);
    expect(sliceFill(SLICE_COLORS[4]!)).toBe(`var(--chart-5, ${SLICE_COLORS[4]})`);
  });

  it('keeps other colors unchanged', () => {
    expect(sliceFill(OTHER_COLOR)).toBe(OTHER_COLOR);
    expect(sliceFill('#123456')).toBe('#123456');
  });
});
