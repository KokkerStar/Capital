import { describe, expect, it } from 'vitest';
import { buildActualPlanSource } from './actualSource';
import { FIXTURE_SHIFT_OFF, FIXTURE_SHIFT_ON } from './test-fixtures';
import type { BudgetKind, BudgetPlanEntry, BudgetSettings, Transaction } from './types';

const META = { createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' };

function plan(categoryId: string, month: string, amountMinor: number): BudgetPlanEntry {
  return { id: `${categoryId}-${month}`, categoryId, month, amountMinor, currency: 'PLN', ...META };
}

let nextId = 0;
function tx(kind: BudgetKind, categoryId: string, date: string, amountMinor: number): Transaction {
  nextId += 1;
  return { id: `t${nextId}`, kind, categoryId, date, amountMinor, currency: 'PLN', ...META };
}

function build(options: {
  transactions: Transaction[];
  planEntries?: BudgetPlanEntry[];
  currentMonth?: string;
  shift?: BudgetSettings['lateIncomeShift'];
}) {
  return buildActualPlanSource({
    year: 2026,
    currentMonth: options.currentMonth ?? '2026-04',
    planEntries: options.planEntries ?? [],
    transactions: options.transactions,
    shift: options.shift ?? FIXTURE_SHIFT_OFF,
  });
}

describe('buildActualPlanSource', () => {
  it('sums finished months with transactions and takes the plan elsewhere', () => {
    const source = build({
      transactions: [
        tx('expense', 'E1', '2026-01-05', 1_000),
        tx('expense', 'E1', '2026-01-31', 500),
        tx('expense', 'E1', '2026-03-10', 700),
        tx('expense', 'E1', '2026-04-02', 99), // miesiąc trwa
        tx('expense', 'E1', '2025-12-31', 99),
      ],
      planEntries: [
        plan('E1', '2026-01', 9_000),
        plan('E1', '2026-02', 8_000),
        plan('E1', '2026-04', 7_000),
        plan('E1', '2025-02', 1),
      ],
    });

    expect(source.amounts).toEqual([
      { categoryId: 'E1', month: '2026-01', amountMinor: 1_500 },
      { categoryId: 'E1', month: '2026-02', amountMinor: 8_000 },
      { categoryId: 'E1', month: '2026-03', amountMinor: 700 },
      { categoryId: 'E1', month: '2026-04', amountMinor: 7_000 },
    ]);
    expect(source.actualMonths).toEqual(['2026-01', '2026-03']);
    expect(source.planMonths).toEqual(['2026-02', '2026-04']);
    expect(source.emptyMonths).toHaveLength(8);
  });

  it('does not fill a planned category without transactions in a month with actuals', () => {
    const source = build({
      transactions: [tx('expense', 'E1', '2026-01-05', 1_000)],
      planEntries: [plan('E2', '2026-01', 400)],
    });
    expect(source.amounts).toEqual([{ categoryId: 'E1', month: '2026-01', amountMinor: 1_000 }]);
  });

  it('counts every month of a past year, December included', () => {
    const source = build({
      transactions: [tx('expense', 'E1', '2026-12-31', 1_000)],
      currentMonth: '2027-01',
    });
    expect(source.actualMonths).toEqual(['2026-12']);
  });

  it('counts late income in the month it is shifted to', () => {
    const source = build({
      transactions: [
        tx('income', 'I1', '2025-12-28', 5_000),
        tx('expense', 'E1', '2026-01-05', 1_000),
        tx('income', 'I1', '2026-01-28', 6_000),
      ],
      planEntries: [plan('I1', '2026-02', 5_500), plan('E1', '2026-02', 900)],
      shift: FIXTURE_SHIFT_ON,
    });
    expect(source.amounts.filter((item) => item.month === '2026-01')).toEqual([
      { categoryId: 'I1', month: '2026-01', amountMinor: 5_000 },
      { categoryId: 'E1', month: '2026-01', amountMinor: 1_000 },
    ]);
  });

  it('does not treat a month as done when it only has income shifted in or out', () => {
    const source = build({
      transactions: [tx('income', 'I1', '2026-01-28', 6_000)],
      planEntries: [plan('E1', '2026-01', 900), plan('E1', '2026-02', 900)],
      shift: FIXTURE_SHIFT_ON,
    });
    expect(source.actualMonths).toEqual([]);
    expect(source.planMonths).toEqual(['2026-01', '2026-02']);
  });
});
