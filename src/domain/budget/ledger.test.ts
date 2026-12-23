import { describe, expect, it } from 'vitest';
import { balanceAt, buildLedger, effectiveDate } from './ledger';
import type { BudgetSettings, Transaction } from './types';

function makeTx(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: 'tx-1',
    createdAt: '2026-03-01T10:00:00Z',
    updatedAt: '2026-03-01T10:00:00Z',
    date: '2026-03-01',
    kind: 'income',
    categoryId: 'cat-1',
    amountMinor: 100000,
    currency: 'PLN',
    ...overrides,
  };
}

describe('budget ledger', () => {
  const shiftOn25: BudgetSettings['lateIncomeShift'] = { enabled: true, fromDay: 25 };
  const shiftOff25: BudgetSettings['lateIncomeShift'] = { enabled: false, fromDay: 25 };

  describe('effectiveDate', () => {
    it('shifts income on or after fromDay to first day of next month', () => {
      expect(effectiveDate({ date: '2026-03-25', kind: 'income' }, shiftOn25)).toBe('2026-04-01');
      expect(effectiveDate({ date: '2026-03-24', kind: 'income' }, shiftOn25)).toBe('2026-03-24');
      expect(effectiveDate({ date: '2026-12-28', kind: 'income' }, shiftOn25)).toBe('2027-01-01');
    });

    it('does not shift expenses, when shift is disabled, or when fromDay exceeds month length', () => {
      expect(effectiveDate({ date: '2026-03-28', kind: 'expense' }, shiftOn25)).toBe('2026-03-28');
      expect(effectiveDate({ date: '2026-03-28', kind: 'income' }, shiftOff25)).toBe('2026-03-28');
      expect(
        effectiveDate({ date: '2026-02-28', kind: 'income' }, { enabled: true, fromDay: 31 }),
      ).toBe('2026-02-28');
    });
  });

  describe('buildLedger', () => {
    it('computes signed amounts and running balance for income, expense, and savings', () => {
      const transactions: Transaction[] = [
        makeTx({
          id: 'tx-1',
          date: '2026-03-01',
          createdAt: '2026-03-01T08:00:00Z',
          kind: 'income',
          categoryId: 'cat-inc',
          amountMinor: 100000,
        }),
        makeTx({
          id: 'tx-2',
          date: '2026-03-02',
          createdAt: '2026-03-02T09:00:00Z',
          kind: 'expense',
          categoryId: 'cat-exp',
          amountMinor: 20000,
        }),
        makeTx({
          id: 'tx-3',
          date: '2026-03-02',
          createdAt: '2026-03-02T10:00:00Z',
          kind: 'savings',
          categoryId: 'cat-sav',
          amountMinor: 30000,
        }),
      ];

      const rows = buildLedger(transactions, shiftOff25);
      expect(rows.map((r) => r.signedMinor)).toEqual([100000, -20000, -30000]);
      expect(rows.map((r) => r.balanceMinor)).toEqual([100000, 80000, 50000]);
    });

    it('sorts same-day transactions deterministically by createdAt then id', () => {
      const txLater = makeTx({
        id: 'tx-a',
        date: '2026-03-05',
        createdAt: '2026-03-05T12:00:00Z',
        amountMinor: 1000,
      });
      const txEarlier = makeTx({
        id: 'tx-z',
        date: '2026-03-05',
        createdAt: '2026-03-05T08:00:00Z',
        amountMinor: 2000,
      });
      const rowsByCreatedAt = buildLedger([txLater, txEarlier], shiftOff25);
      expect(rowsByCreatedAt.map((r) => r.transaction.id)).toEqual(['tx-z', 'tx-a']);

      const txSameTimeB = makeTx({
        id: 'tx-b',
        date: '2026-03-05',
        createdAt: '2026-03-05T08:00:00Z',
      });
      const txSameTimeA = makeTx({
        id: 'tx-a',
        date: '2026-03-05',
        createdAt: '2026-03-05T08:00:00Z',
      });
      const rowsById = buildLedger([txSameTimeB, txSameTimeA], shiftOff25);
      expect(rowsById.map((r) => r.transaction.id)).toEqual(['tx-a', 'tx-b']);
    });

    it('does not mutate frozen input array', () => {
      const input = Object.freeze([
        makeTx({ id: 'tx-2', date: '2026-03-02' }),
        makeTx({ id: 'tx-1', date: '2026-03-01' }),
      ]);

      const rows = buildLedger(input, shiftOff25);
      expect(rows.map((r) => r.transaction.id)).toEqual(['tx-1', 'tx-2']);
      expect(input.map((t) => t.id)).toEqual(['tx-2', 'tx-1']);
    });

    it('returns empty array for empty input', () => {
      expect(buildLedger([], shiftOn25)).toEqual([]);
    });

    it('throws RangeError when currencies are mixed', () => {
      const mixed = [
        makeTx({ id: 'tx-1', currency: 'PLN' }),
        makeTx({ id: 'tx-2', currency: 'EUR' }),
      ];
      expect(() => buildLedger(mixed, shiftOff25)).toThrow(RangeError);
    });
  });

  describe('balanceAt', () => {
    it('computes balance up to and including date', () => {
      const transactions: Transaction[] = [
        makeTx({ id: 'tx-1', date: '2026-03-01', kind: 'income', amountMinor: 100000 }),
        makeTx({ id: 'tx-2', date: '2026-03-02', kind: 'expense', amountMinor: 20000 }),
        makeTx({ id: 'tx-3', date: '2026-03-02', kind: 'savings', amountMinor: 30000 }),
      ];

      expect(balanceAt(transactions, '2026-03-01')).toBe(100000);
      expect(balanceAt(transactions, '2026-02-28')).toBe(0);
      expect(balanceAt(transactions, '2026-12-31')).toBe(50000);
    });

    it('uses transaction date rather than effectiveDate for balance', () => {
      const tx = makeTx({
        id: 'tx-late',
        date: '2026-03-28',
        kind: 'income',
        amountMinor: 50000,
      });

      const rows = buildLedger([tx], shiftOn25);
      expect(rows[0]?.effectiveDate).toBe('2026-04-01');
      expect(balanceAt([tx], '2026-03-28')).toBe(50000);
    });

    it('throws RangeError when currencies are mixed', () => {
      const mixed = [
        makeTx({ id: 'tx-1', currency: 'PLN' }),
        makeTx({ id: 'tx-2', currency: 'EUR' }),
      ];
      expect(() => balanceAt(mixed, '2026-03-31')).toThrow(RangeError);
    });
  });
});
