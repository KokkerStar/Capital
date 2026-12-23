import { describe, expect, it } from 'vitest';
import { planAmount, planRowTotals, planSectionTotals, toBeAllocated } from './plan';
import { FIXTURE_CATEGORIES, FIXTURE_PLAN_ENTRIES } from './test-fixtures';
import type { BudgetPlanEntry } from './types';

describe('budget plan', () => {
  describe('planRowTotals', () => {
    it('computes monthly values and yearly total for a category', () => {
      expect(planRowTotals(FIXTURE_PLAN_ENTRIES, 'I1', 2026)).toEqual({
        months: [500000, 500000, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        total: 1000000,
      });
    });

    it('sums multiple entries for the same category and month', () => {
      const extraEntry: BudgetPlanEntry = {
        id: 'p-e1-01-extra',
        categoryId: 'E1',
        month: '2026-01',
        amountMinor: 5000,
        currency: 'PLN',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      };

      const result = planRowTotals([...FIXTURE_PLAN_ENTRIES, extraEntry], 'E1', 2026);
      expect(result.months[0]).toBe(205000);
      expect(result.months[1]).toBe(250000);
      expect(result.total).toBe(455000);
    });
  });

  describe('planSectionTotals', () => {
    it('sums entries across categories of the given kind', () => {
      expect(planSectionTotals(FIXTURE_PLAN_ENTRIES, FIXTURE_CATEGORIES, 'expense', 2026)).toEqual({
        months: [300000, 250000, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        total: 550000,
      });
    });

    it('ignores entries whose categoryId is not in categories and includes archived categories with entries', () => {
      const orphanEntry: BudgetPlanEntry = {
        id: 'p-orphan',
        categoryId: 'UNKNOWN',
        month: '2026-01',
        amountMinor: 99999,
        currency: 'PLN',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      };
      const archivedEntry: BudgetPlanEntry = {
        id: 'p-e3-01',
        categoryId: 'E3',
        month: '2026-01',
        amountMinor: 15000,
        currency: 'PLN',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      };

      const withoutArchived = planSectionTotals(
        [...FIXTURE_PLAN_ENTRIES, orphanEntry],
        FIXTURE_CATEGORIES,
        'expense',
        2026,
      );
      expect(withoutArchived.months[0]).toBe(300000);
      expect(withoutArchived.total).toBe(550000);

      const withArchived = planSectionTotals(
        [...FIXTURE_PLAN_ENTRIES, orphanEntry, archivedEntry],
        FIXTURE_CATEGORIES,
        'expense',
        2026,
      );
      expect(withArchived.months[0]).toBe(315000);
      expect(withArchived.total).toBe(565000);
    });
  });

  describe('toBeAllocated', () => {
    it('computes income minus expenses and savings per month and year', () => {
      expect(toBeAllocated(FIXTURE_PLAN_ENTRIES, FIXTURE_CATEGORIES, 2026)).toEqual({
        months: [100000, 150000, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        total: 250000,
      });
    });
  });

  describe('planAmount', () => {
    it('returns category budget for a full year or a single month', () => {
      expect(planAmount(FIXTURE_PLAN_ENTRIES, 'E1', { kind: 'year', year: 2026 })).toBe(450000);
      expect(planAmount(FIXTURE_PLAN_ENTRIES, 'E1', { kind: 'month', month: '2026-02' })).toBe(
        250000,
      );
    });
  });
});
