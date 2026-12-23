import { describe, expect, it } from 'vitest';
import { sortByPerformance, topCategories } from './charts';
import type { CategoryPerformance } from './performance';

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
});
