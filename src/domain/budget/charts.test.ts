import { describe, expect, it } from 'vitest';
import { monthlyPerformance, sortByPerformance, topCategories } from './charts';
import { categoryPerformance, type CategoryPerformance } from './performance';
import type { BudgetCategory, BudgetKind, BudgetPlanEntry, Transaction } from './types';

function makePerf(overrides: Partial<CategoryPerformance> = {}): CategoryPerformance {
  return {
    categoryId: 'E1',
    kind: 'expense',
    order: 0,
    trackedMinor: 0,
    budgetMinor: 0,
    complBp: null,
    remainingMinor: 0,
    excessMinor: 0,
    ...overrides,
  };
}

describe('budget charts', () => {
  describe('topCategories', () => {
    it('returns top 5 non-zero categories plus other for the remainder', () => {
      const rows: CategoryPerformance[] = [
        makePerf({ categoryId: 'E1', order: 0, trackedMinor: 50 }),
        makePerf({ categoryId: 'E2', order: 1, trackedMinor: 40 }),
        makePerf({ categoryId: 'E3', order: 2, trackedMinor: 30 }),
        makePerf({ categoryId: 'E4', order: 3, trackedMinor: 20 }),
        makePerf({ categoryId: 'E5', order: 4, trackedMinor: 10 }),
        makePerf({ categoryId: 'E6', order: 5, trackedMinor: 5 }),
        makePerf({ categoryId: 'E7', order: 6, trackedMinor: 0 }),
        makePerf({ categoryId: 'I1', kind: 'income', order: 0, trackedMinor: 999 }),
      ];

      expect(topCategories(rows, 'expense')).toEqual([
        { categoryId: 'E1', amountMinor: 50 },
        { categoryId: 'E2', amountMinor: 40 },
        { categoryId: 'E3', amountMinor: 30 },
        { categoryId: 'E4', amountMinor: 20 },
        { categoryId: 'E5', amountMinor: 10 },
        { categoryId: 'other', amountMinor: 5 },
      ]);
    });

    it('omits other slice when non-zero categories fit within limit', () => {
      const rows: CategoryPerformance[] = [
        makePerf({ categoryId: 'E1', order: 0, trackedMinor: 40 }),
        makePerf({ categoryId: 'E2', order: 1, trackedMinor: 30 }),
        makePerf({ categoryId: 'E3', order: 2, trackedMinor: 20 }),
        makePerf({ categoryId: 'E4', order: 3, trackedMinor: 10 }),
        makePerf({ categoryId: 'E5', order: 4, trackedMinor: 0 }),
      ];

      expect(topCategories(rows, 'expense')).toEqual([
        { categoryId: 'E1', amountMinor: 40 },
        { categoryId: 'E2', amountMinor: 30 },
        { categoryId: 'E3', amountMinor: 20 },
        { categoryId: 'E4', amountMinor: 10 },
      ]);
    });

    it('breaks ties by ascending order (higher order comes later)', () => {
      const rows: CategoryPerformance[] = [
        makePerf({ categoryId: 'E-late', order: 5, trackedMinor: 30 }),
        makePerf({ categoryId: 'E-early', order: 1, trackedMinor: 30 }),
      ];

      expect(topCategories(rows, 'expense')).toEqual([
        { categoryId: 'E-early', amountMinor: 30 },
        { categoryId: 'E-late', amountMinor: 30 },
      ]);
    });

    it('supports slicing by budgetMinor when opts.by is budget', () => {
      const rows: CategoryPerformance[] = [
        makePerf({ categoryId: 'E1', order: 0, trackedMinor: 10, budgetMinor: 100 }),
        makePerf({ categoryId: 'E2', order: 1, trackedMinor: 500, budgetMinor: 250 }),
        makePerf({ categoryId: 'E3', order: 2, trackedMinor: 90, budgetMinor: 0 }),
      ];

      expect(topCategories(rows, 'expense', { by: 'budget' })).toEqual([
        { categoryId: 'E2', amountMinor: 250 },
        { categoryId: 'E1', amountMinor: 100 },
      ]);
    });
  });

  describe('sortByPerformance', () => {
    it('sorts by tracked desc, budget desc, order asc without mutating input', () => {
      const rows = Object.freeze([
        makePerf({ categoryId: 'E-low-budget', order: 0, trackedMinor: 100, budgetMinor: 50 }),
        makePerf({ categoryId: 'E-high-budget', order: 2, trackedMinor: 100, budgetMinor: 200 }),
        makePerf({ categoryId: 'E-top', order: 5, trackedMinor: 300, budgetMinor: 10 }),
        makePerf({ categoryId: 'E-tie-later', order: 3, trackedMinor: 100, budgetMinor: 200 }),
      ]);

      const sorted = sortByPerformance(rows);
      expect(sorted.map((r) => r.categoryId)).toEqual([
        'E-top',
        'E-high-budget',
        'E-tie-later',
        'E-low-budget',
      ]);
      expect(rows.map((r) => r.categoryId)).toEqual([
        'E-low-budget',
        'E-high-budget',
        'E-top',
        'E-tie-later',
      ]);
    });
  });

  describe('monthlyPerformance', () => {
    const TS = '2026-01-01T00:00:00.000Z';
    const meta = { currency: 'PLN' as const, createdAt: TS, updatedAt: TS };
    const cat = (id: string, kind: BudgetKind, archived = false): BudgetCategory => ({
      id,
      kind,
      name: id,
      order: 0,
      archived,
      createdAt: TS,
      updatedAt: TS,
    });
    const plan = (categoryId: string, month: string, amountMinor: number): BudgetPlanEntry => ({
      id: `${categoryId}-${month}`,
      categoryId,
      month,
      amountMinor,
      ...meta,
    });
    const tx = (
      date: string,
      kind: BudgetKind,
      categoryId: string,
      amountMinor: number,
    ): Transaction => ({
      id: `${date}-${categoryId}`,
      date,
      kind,
      categoryId,
      amountMinor,
      ...meta,
    });

    const input = {
      categories: [cat('I', 'income'), cat('E1', 'expense'), cat('E2', 'expense', true)],
      planEntries: [
        plan('I', '2026-01', 500),
        plan('E1', '2026-01', 100),
        plan('E2', '2026-01', 40),
        plan('E1', '2026-12', 70),
        plan('E1', '2025-12', 999),
        plan('nieznana', '2026-01', 999),
      ],
      transactions: [
        tx('2025-12-28', 'income', 'I', 300),
        tx('2026-01-05', 'expense', 'E1', 150),
        tx('2026-01-06', 'expense', 'E2', 10),
        tx('2026-12-28', 'income', 'I', 800),
        tx('2027-01-02', 'expense', 'E1', 999),
      ],
      year: 2026,
      shift: { enabled: true, fromDay: 25 },
    };

    it('returns 12 months and moves late income to its effective month', () => {
      const months = monthlyPerformance(input);

      expect(months.map((row) => row.month)).toEqual(
        Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`),
      );
      expect(months[0]).toEqual({
        month: '2026-01',
        tracked: { income: 300, expense: 160, savings: 0 },
        budget: { income: 500, expense: 140, savings: 0 },
      });
      expect(months[11]).toEqual({
        month: '2026-12',
        tracked: { income: 0, expense: 0, savings: 0 },
        budget: { income: 0, expense: 70, savings: 0 },
      });
    });

    it('adds up to the whole-year performance of each kind', () => {
      const months = monthlyPerformance(input);
      const rows = categoryPerformance({ ...input, period: { kind: 'year', year: 2026 } });

      for (const kind of ['income', 'expense', 'savings'] as const) {
        const ofKind = rows.filter((row) => row.kind === kind);
        const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0);
        expect(sum(months.map((m) => m.tracked[kind]))).toBe(
          sum(ofKind.map((row) => row.trackedMinor)),
        );
        expect(sum(months.map((m) => m.budget[kind]))).toBe(
          sum(ofKind.map((row) => row.budgetMinor)),
        );
      }
    });
  });
});
