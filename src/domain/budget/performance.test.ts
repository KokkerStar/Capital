import { describe, expect, it } from 'vitest';
import { categoryPerformance, periodTotals, ratioBp, savingsRateBp } from './performance';
import {
  FIXTURE_CATEGORIES,
  FIXTURE_PLAN_ENTRIES,
  FIXTURE_SHIFT_OFF,
  FIXTURE_SHIFT_ON,
  FIXTURE_TRANSACTIONS,
} from './test-fixtures';

describe('budget performance', () => {
  describe('ratioBp', () => {
    it('rounds half away from zero using integer arithmetic and returns null on zero denominator', () => {
      expect(ratioBp(1, 3)).toBe(3333);
      expect(ratioBp(2, 3)).toBe(6667);
      expect(ratioBp(1, 8)).toBe(1250);
      expect(ratioBp(1, 20000)).toBe(1);
      expect(ratioBp(-1, 20000)).toBe(-1);
      expect(ratioBp(5, 0)).toBeNull();
    });
  });

  describe('periodTotals', () => {
    it('aggregates transactions by effectiveDate for a month with shift enabled', () => {
      expect(
        periodTotals(FIXTURE_TRANSACTIONS, { kind: 'month', month: '2026-01' }, FIXTURE_SHIFT_ON),
      ).toEqual({
        incomeMinor: 500000,
        expenseMinor: 340000,
        savingsMinor: 120000,
        balanceMinor: 40000,
      });
    });

    it('aggregates both shifted incomes in full year 2026', () => {
      const totals = periodTotals(
        FIXTURE_TRANSACTIONS,
        { kind: 'year', year: 2026 },
        FIXTURE_SHIFT_ON,
      );
      expect(totals.incomeMinor).toBe(1020000);
    });

    it('uses raw transaction date when late income shift is disabled', () => {
      const totals = periodTotals(
        FIXTURE_TRANSACTIONS,
        { kind: 'month', month: '2026-01' },
        FIXTURE_SHIFT_OFF,
      );
      expect(totals.incomeMinor).toBe(520000);
    });
  });

  describe('categoryPerformance', () => {
    it('computes performance rows for 2026-01 in canonical kind/order/id sequence', () => {
      const rows = categoryPerformance({
        categories: [...FIXTURE_CATEGORIES].reverse(),
        planEntries: FIXTURE_PLAN_ENTRIES,
        transactions: FIXTURE_TRANSACTIONS,
        period: { kind: 'month', month: '2026-01' },
        shift: FIXTURE_SHIFT_ON,
      });

      expect(rows.map((r) => r.categoryId)).toEqual(['I1', 'E1', 'E2', 'E3', 'S1']);

      const byId = new Map(rows.map((r) => [r.categoryId, r]));
      expect(byId.get('E1')).toEqual({
        categoryId: 'E1',
        kind: 'expense',
        order: 0,
        trackedMinor: 230000,
        budgetMinor: 200000,
        complBp: 11500,
        remainingMinor: 0,
        excessMinor: 30000,
      });
      expect(byId.get('E2')).toEqual({
        categoryId: 'E2',
        kind: 'expense',
        order: 1,
        trackedMinor: 100000,
        budgetMinor: 100000,
        complBp: 10000,
        remainingMinor: 0,
        excessMinor: 0,
      });
      expect(byId.get('I1')).toEqual({
        categoryId: 'I1',
        kind: 'income',
        order: 0,
        trackedMinor: 500000,
        budgetMinor: 500000,
        complBp: 10000,
        remainingMinor: 0,
        excessMinor: 0,
      });
      expect(byId.get('S1')).toEqual({
        categoryId: 'S1',
        kind: 'savings',
        order: 0,
        trackedMinor: 120000,
        budgetMinor: 100000,
        complBp: 12000,
        remainingMinor: 0,
        excessMinor: 20000,
      });
      expect(byId.get('E3')).toEqual({
        categoryId: 'E3',
        kind: 'expense',
        order: 2,
        trackedMinor: 10000,
        budgetMinor: 0,
        complBp: null,
        remainingMinor: 0,
        excessMinor: 10000,
      });
    });

    it('omits archived categories with zero tracked and zero budget, keeping active categories', () => {
      const rows = categoryPerformance({
        categories: FIXTURE_CATEGORIES,
        planEntries: FIXTURE_PLAN_ENTRIES,
        transactions: FIXTURE_TRANSACTIONS,
        period: { kind: 'month', month: '2026-03' },
        shift: FIXTURE_SHIFT_ON,
      });

      expect(rows.map((r) => r.categoryId)).toEqual(['I1', 'E1', 'E2', 'S1']);
      for (const row of rows) {
        expect(row.trackedMinor).toBe(0);
        expect(row.budgetMinor).toBe(0);
        expect(row.complBp).toBeNull();
        expect(row.remainingMinor).toBe(0);
        expect(row.excessMinor).toBe(0);
      }
    });
  });

  describe('savingsRateBp', () => {
    it('computes allocated and notSpent savings rates for 2026-01', () => {
      const totals = periodTotals(
        FIXTURE_TRANSACTIONS,
        { kind: 'month', month: '2026-01' },
        FIXTURE_SHIFT_ON,
      );
      expect(savingsRateBp(totals, 'allocated')).toBe(2400);
      expect(savingsRateBp(totals, 'notSpent')).toBe(3200);
    });

    it('returns null when income is zero in both modes', () => {
      const zeroIncome = {
        incomeMinor: 0,
        expenseMinor: 50000,
        savingsMinor: 10000,
        balanceMinor: -60000,
      };
      expect(savingsRateBp(zeroIncome, 'allocated')).toBeNull();
      expect(savingsRateBp(zeroIncome, 'notSpent')).toBeNull();
    });

    it('allows negative notSpent savings rate when expenses exceed income', () => {
      const overspent = {
        incomeMinor: 100000,
        expenseMinor: 150000,
        savingsMinor: 0,
        balanceMinor: -50000,
      };
      expect(savingsRateBp(overspent, 'notSpent')).toBe(-5000);
    });
  });
});
