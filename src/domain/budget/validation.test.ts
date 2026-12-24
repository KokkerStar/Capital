import { describe, expect, it } from 'vitest';
import { err, ok } from '../shared/result';
import type { BudgetKind } from './types';
import {
  isDuplicateCategoryName,
  validateBudgetCategory,
  validateBudgetSettings,
  validatePlanEntry,
  validateTransaction,
} from './validation';

describe('budget validation', () => {
  describe('validateBudgetCategory', () => {
    it('rejects whitespace-only name as required', () => {
      expect(validateBudgetCategory({ kind: 'income', name: '  ' })).toEqual(
        err([{ field: 'name', code: 'required' }]),
      );
    });

    it('rejects name longer than 60 characters as tooLong', () => {
      expect(validateBudgetCategory({ kind: 'expense', name: 'a'.repeat(61) })).toEqual(
        err([{ field: 'name', code: 'tooLong' }]),
      );
    });

    it('trims valid name and returns ok', () => {
      expect(validateBudgetCategory({ kind: 'income', name: '  Wpływ A  ' })).toEqual(
        ok({ kind: 'income', name: 'Wpływ A' }),
      );
    });

    it('rejects invalid kind as required', () => {
      expect(validateBudgetCategory({ kind: 'other' as BudgetKind, name: 'Wydatek B' })).toEqual(
        err([{ field: 'kind', code: 'required' }]),
      );
    });
  });

  describe('validateTransaction', () => {
    const incomeCategory = { kind: 'income' as const };
    const expenseCategory = { kind: 'expense' as const };

    it('rejects zero, negative, and non-integer amountMinor', () => {
      expect(
        validateTransaction(
          {
            date: '2026-03-10',
            kind: 'expense',
            categoryId: 'cat-1',
            amountMinor: 0,
            currency: 'PLN',
          },
          expenseCategory,
        ),
      ).toEqual(err([{ field: 'amountMinor', code: 'mustBePositive' }]));

      expect(
        validateTransaction(
          {
            date: '2026-03-10',
            kind: 'expense',
            categoryId: 'cat-1',
            amountMinor: -5,
            currency: 'PLN',
          },
          expenseCategory,
        ),
      ).toEqual(err([{ field: 'amountMinor', code: 'mustBePositive' }]));

      expect(
        validateTransaction(
          {
            date: '2026-03-10',
            kind: 'expense',
            categoryId: 'cat-1',
            amountMinor: 12.5,
            currency: 'PLN',
          },
          expenseCategory,
        ),
      ).toEqual(err([{ field: 'amountMinor', code: 'invalidAmount' }]));
    });

    it('rejects kind mismatch between transaction and category', () => {
      expect(
        validateTransaction(
          {
            date: '2026-03-10',
            kind: 'income',
            categoryId: 'cat-exp',
            amountMinor: 10000,
            currency: 'PLN',
          },
          expenseCategory,
        ),
      ).toEqual(err([{ field: 'kind', code: 'kindMismatch' }]));
    });

    it('rejects missing category as categoryId required', () => {
      expect(
        validateTransaction(
          {
            date: '2026-03-10',
            kind: 'income',
            categoryId: 'cat-missing',
            amountMinor: 10000,
            currency: 'PLN',
          },
          undefined,
        ),
      ).toEqual(err([{ field: 'categoryId', code: 'required' }]));
    });

    it('collects invalid date and invalid currency together', () => {
      expect(
        validateTransaction(
          {
            date: '2026-02-30',
            kind: 'income',
            categoryId: 'cat-inc',
            amountMinor: 10000,
            currency: 'EUR',
          },
          incomeCategory,
        ),
      ).toEqual(
        err([
          { field: 'date', code: 'invalidDate' },
          { field: 'currency', code: 'invalidCurrency' },
        ]),
      );
    });

    it('allows future dates for planned transactions', () => {
      expect(
        validateTransaction(
          {
            date: '2099-05-01',
            kind: 'income',
            categoryId: 'cat-inc',
            amountMinor: 50000,
            currency: 'PLN',
          },
          incomeCategory,
        ),
      ).toEqual(
        ok({
          date: '2099-05-01',
          kind: 'income',
          categoryId: 'cat-inc',
          amountMinor: 50000,
          currency: 'PLN',
        }),
      );
    });

    it('omits whitespace-only details and rejects details longer than 500 chars', () => {
      const result = validateTransaction(
        {
          date: '2026-03-10',
          kind: 'income',
          categoryId: 'cat-inc',
          amountMinor: 50000,
          currency: 'PLN',
          details: '   ',
        },
        incomeCategory,
      );
      expect(result).toEqual(
        ok({
          date: '2026-03-10',
          kind: 'income',
          categoryId: 'cat-inc',
          amountMinor: 50000,
          currency: 'PLN',
        }),
      );
      if (result.ok) {
        expect('details' in result.value).toBe(false);
      }

      expect(
        validateTransaction(
          {
            date: '2026-03-10',
            kind: 'income',
            categoryId: 'cat-inc',
            amountMinor: 50000,
            currency: 'PLN',
            details: 'x'.repeat(501),
          },
          incomeCategory,
        ),
      ).toEqual(err([{ field: 'details', code: 'tooLong' }]));
    });
  });

  describe('validatePlanEntry', () => {
    it('accepts zero amountMinor and rejects negative amountMinor or invalid month', () => {
      expect(
        validatePlanEntry({
          categoryId: 'cat-1',
          month: '2026-03',
          amountMinor: 0,
          currency: 'PLN',
        }),
      ).toEqual(
        ok({
          categoryId: 'cat-1',
          month: '2026-03',
          amountMinor: 0,
          currency: 'PLN',
        }),
      );

      expect(
        validatePlanEntry({
          categoryId: 'cat-1',
          month: '2026-03',
          amountMinor: -1,
          currency: 'PLN',
        }),
      ).toEqual(err([{ field: 'amountMinor', code: 'invalidAmount' }]));

      expect(
        validatePlanEntry({
          categoryId: 'cat-1',
          month: '2026-13',
          amountMinor: 1000,
          currency: 'PLN',
        }),
      ).toEqual(err([{ field: 'month', code: 'invalidDate' }]));
    });
  });

  describe('validateBudgetSettings', () => {
    it('rejects out-of-range fromDay and budgetStartYear', () => {
      expect(
        validateBudgetSettings({
          budgetStartYear: 2026,
          lateIncomeShift: { enabled: true, fromDay: 0 },
          savingsRateMode: 'allocated',
        }),
      ).toEqual(err([{ field: 'fromDay', code: 'outOfRange' }]));

      expect(
        validateBudgetSettings({
          budgetStartYear: 2026,
          lateIncomeShift: { enabled: true, fromDay: 32 },
          savingsRateMode: 'allocated',
        }),
      ).toEqual(err([{ field: 'fromDay', code: 'outOfRange' }]));

      expect(
        validateBudgetSettings({
          budgetStartYear: 1999,
          lateIncomeShift: { enabled: false, fromDay: 25 },
          savingsRateMode: 'allocated',
        }),
      ).toEqual(err([{ field: 'budgetStartYear', code: 'outOfRange' }]));
    });

    it('accepts valid settings at boundary values', () => {
      const settings = {
        budgetStartYear: 2000,
        lateIncomeShift: { enabled: true, fromDay: 31 },
        savingsRateMode: 'notSpent' as const,
      };
      expect(validateBudgetSettings(settings)).toEqual(ok(settings));
    });
  });
});

describe('isDuplicateCategoryName', () => {
  const existing = [
    { id: 'b', kind: 'expense' as const, name: 'Wydatek B', archived: false },
    { id: 'z', kind: 'expense' as const, name: 'Zarchiwizowany Z', archived: true },
    { id: 'w', kind: 'income' as const, name: 'Wpływ A', archived: false },
  ];

  it('detects the same name in the same kind after trim, ignoring case', () => {
    expect(isDuplicateCategoryName(' wydatek b ', 'expense', existing)).toBe(true);
    expect(isDuplicateCategoryName('WPŁYW A', 'income', existing)).toBe(true);
  });

  it('ignores another kind, archived categories and the excluded own record', () => {
    expect(isDuplicateCategoryName('Wydatek B', 'savings', existing)).toBe(false);
    expect(isDuplicateCategoryName('Zarchiwizowany Z', 'expense', existing)).toBe(false);
    expect(isDuplicateCategoryName('Wydatek B', 'expense', existing, 'b')).toBe(false);
    expect(isDuplicateCategoryName('Wydatek C', 'expense', existing)).toBe(false);
  });
});
