import { describe, expect, it } from 'vitest';
import type { BudgetCategory, BudgetKind, BudgetPlanEntry } from '../domain';
import { buildPlanGrid } from './budgetPlanData';

const TS = '2026-01-01T00:00:00.000Z';

function cat(id: string, kind: BudgetKind, order = 0, archived = false): BudgetCategory {
  return { id, kind, name: id, order, archived, createdAt: TS, updatedAt: TS };
}

function entry(categoryId: string, month: string, amountMinor: number): BudgetPlanEntry {
  return {
    id: `${categoryId}-${month}`,
    categoryId,
    month: month as BudgetPlanEntry['month'],
    amountMinor,
    currency: 'PLN',
    createdAt: TS,
    updatedAt: TS,
  };
}

describe('buildPlanGrid', () => {
  it('builds rows, section totals and to-be-allocated for one year', () => {
    const categories = [
      cat('Wpływ A', 'income', 0),
      cat('Wpływ B', 'income', 1),
      cat('Wydatek B', 'expense'),
    ];
    const entries = [
      entry('Wpływ A', '2026-01', 500_000),
      entry('Wpływ B', '2026-01', 100_000),
      entry('Wpływ A', '2026-12', 200_000),
      entry('Wydatek B', '2026-01', 120_050),
    ];

    const grid = buildPlanGrid(categories, entries, 2026);

    expect(grid.months[0]).toBe('2026-01');
    expect(grid.months).toHaveLength(12);
    const [income, expense, savings] = grid.sections;
    expect(income.rows.map((r) => r.category.id)).toEqual(['Wpływ A', 'Wpływ B']);
    expect(income.rows[0]!.months[0]).toBe(500_000);
    expect(income.rows[0]!.months[11]).toBe(200_000);
    expect(income.rows[0]!.total).toBe(700_000);
    expect(income.totals.months[0]).toBe(600_000);
    expect(income.totals.total).toBe(800_000);
    expect(expense.totals.total).toBe(120_050);
    expect(savings.rows).toEqual([]);
    expect(grid.toBeAllocated.months[0]).toBe(600_000 - 120_050);
    expect(grid.toBeAllocated.total).toBe(800_000 - 120_050);
  });

  it('shows an archived category only with an entry in the year, read-only and counted', () => {
    const categories = [
      cat('Wydatek A', 'expense', 0),
      cat('Wydatek Z', 'expense', 1, true),
      cat('Wydatek Y', 'expense', 2, true),
    ];
    const entries = [entry('Wydatek Z', '2026-05', 1_000), entry('Wydatek Y', '2025-05', 9_999)];

    const grid = buildPlanGrid(categories, entries, 2026);
    const expense = grid.sections[1];

    expect(expense.rows.map((r) => [r.category.id, r.readOnly])).toEqual([
      ['Wydatek A', false],
      ['Wydatek Z', true],
    ]);
    expect(expense.totals.months[4]).toBe(1_000);
    expect(grid.toBeAllocated.months[4]).toBe(-1_000);
  });

  it('ignores entries from other years', () => {
    const grid = buildPlanGrid(
      [cat('Wpływ A', 'income')],
      [entry('Wpływ A', '2025-12', 1), entry('Wpływ A', '2027-01', 2)],
      2026,
    );
    expect(grid.sections[0].rows[0]!.total).toBe(0);
    expect(grid.toBeAllocated.total).toBe(0);
  });

  it('returns three empty sections with zero totals without categories', () => {
    const grid = buildPlanGrid([], [], 2026);
    expect(grid.sections.map((s) => [s.kind, s.rows.length, s.totals.total])).toEqual([
      ['income', 0, 0],
      ['expense', 0, 0],
      ['savings', 0, 0],
    ]);
    expect(grid.toBeAllocated.months.every((m) => m === 0)).toBe(true);
  });
});
