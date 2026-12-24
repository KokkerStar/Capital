import { describe, expect, it } from 'vitest';
import type { BudgetCategory, BudgetKind, Transaction } from '../domain';
import { buildMonthView } from './budgetTransactionsData';

const TS = '2026-01-01T00:00:00.000Z';
const SHIFT_ON = { enabled: true, fromDay: 25 };
const SHIFT_OFF = { enabled: false, fromDay: 25 };

function cat(id: string, kind: BudgetKind): BudgetCategory {
  return { id, kind, name: id, order: 0, archived: false, createdAt: TS, updatedAt: TS };
}

let seq = 0;
function tx(date: string, kind: BudgetKind, categoryId: string, amountMinor: number): Transaction {
  seq += 1;
  return {
    id: `t${String(seq).padStart(3, '0')}`,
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
  cat('I', 'income'),
  cat('E', 'expense'),
  cat('E2', 'expense'),
  cat('S', 'savings'),
];

describe('buildMonthView', () => {
  it('lists only rows of the month with balance carried from earlier months', () => {
    const transactions = [
      tx('2026-11-05', 'income', 'I', 10_000),
      tx('2026-12-02', 'expense', 'E', 3_000),
      tx('2026-12-20', 'savings', 'S', 1_000),
    ];

    const view = buildMonthView({ transactions, categories, month: '2026-12', shift: SHIFT_OFF });

    expect(view.rows.map((r) => r.transaction.date)).toEqual(['2026-12-02', '2026-12-20']);
    expect(view.rows[0]).toMatchObject({
      signedMinor: -3_000,
      balanceMinor: 7_000,
      shifted: false,
    });
    expect(view.rows[1]?.balanceMinor).toBe(6_000);
    expect(view.rows[0]?.category?.id).toBe('E');
  });

  it('marks a late income as shifted and counts it in next month totals only', () => {
    const late = tx('2026-12-28', 'income', 'I', 100_000);
    const transactions = [tx('2026-12-10', 'income', 'I', 500_000), late];

    const dec = buildMonthView({ transactions, categories, month: '2026-12', shift: SHIFT_ON });
    const jan = buildMonthView({ transactions, categories, month: '2027-01', shift: SHIFT_ON });

    const decLate = dec.rows.find((r) => r.transaction.id === late.id);
    expect(decLate).toMatchObject({ shifted: true, effectiveDate: '2027-01-01' });
    expect(dec.totals.incomeMinor).toBe(500_000);
    expect(jan.totals.incomeMinor).toBe(100_000);
    expect(jan.rows).toEqual([]);
  });

  it('filters rows by kind and category without changing balances or totals', () => {
    const transactions = [
      tx('2026-12-01', 'income', 'I', 10_000),
      tx('2026-12-02', 'expense', 'E', 1_000),
      tx('2026-12-03', 'expense', 'E2', 2_000),
    ];
    const full = buildMonthView({ transactions, categories, month: '2026-12', shift: SHIFT_OFF });

    const byKind = buildMonthView({
      transactions,
      categories,
      month: '2026-12',
      shift: SHIFT_OFF,
      filter: { kind: 'expense' },
    });
    const byCategory = buildMonthView({
      transactions,
      categories,
      month: '2026-12',
      shift: SHIFT_OFF,
      filter: { kind: 'expense', categoryId: 'E2' },
    });

    expect(byKind.rows.map((r) => r.balanceMinor)).toEqual([9_000, 7_000]);
    expect(byCategory.rows.map((r) => r.transaction.categoryId)).toEqual(['E2']);
    expect(byCategory.rows[0]?.balanceMinor).toBe(7_000);
    expect(byKind.totals).toEqual(full.totals);
    expect(byCategory.closingBalanceMinor).toBe(full.closingBalanceMinor);
  });

  it('closing balance equals balance at the last day of the month', () => {
    const transactions = [
      tx('2026-12-31', 'income', 'I', 5_000),
      tx('2027-01-01', 'expense', 'E', 1_000),
    ];

    const view = buildMonthView({ transactions, categories, month: '2026-12', shift: SHIFT_ON });

    expect(view.closingBalanceMinor).toBe(5_000);
  });

  it('keeps a row whose category is missing', () => {
    const transactions = [tx('2026-12-05', 'expense', 'gone', 1_000)];

    const view = buildMonthView({ transactions, categories, month: '2026-12', shift: SHIFT_OFF });

    expect(view.rows).toHaveLength(1);
    expect(view.rows[0]?.category).toBeUndefined();
  });
});
