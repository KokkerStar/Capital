import { describe, expect, it } from 'vitest';
import { FIXTURE_CATEGORIES, FIXTURE_TRANSACTIONS } from '../budget/test-fixtures';
import { categoryKeyId } from './categories';
import { buildTransactionImport } from './transactions';
import type { CategoryResolution, ColumnMapping, RawSheet } from './types';

const MAPPING: ColumnMapping = {
  headerRow: 1,
  columns: { date: 0, kind: 1, category: 2, amount: 3, details: 4 },
};

// Numer wiersza w Excelu = indeks + 1.
const SHEET: RawSheet = {
  name: 'Budget Tracking',
  rows: [
    ['Budget Tracking', null, null, null, null, null], // 1
    ['Date', 'Type', 'Category', 'Amount', 'Details', 'Balance'], // 2
    ['2026-01-26', 'Income', 'Wpływ A', 5200, null, 5200], // 3: duplikat tx-i1-jan
    ['10.02.2026', 'Wydatki', ' wydatek  a ', '1 234,50 zł', ' Pozycja A ', 0], // 4
    [null, null, null, null, null, 123], // 5: pusty (tylko kolumna pomijana)
    ['31.02.2026', 'Inne', null, -5, null, null], // 6: 4 błędy
    [46380, 'Savings', 'Oszczędność Z', 100.25, null, null], // 7: nowa kategoria
    ['2026-03-01', 'Expense', 'Wydatek Pominięty', 'abc', null, null], // 8: pominięty mimo błędu
    ['2026-03-02', 'Income', 'Wpływ Nowy', 0, null, null], // 9: błąd, nowa kategoria nieużyta
    ['2026-03-03', 'Expense', 'x'.repeat(61), 10, 'y'.repeat(501), null], // 10: 2 błędy
  ],
};

function resolutions(): Map<string, CategoryResolution> {
  return new Map<string, CategoryResolution>([
    [categoryKeyId({ kind: 'income', name: 'Wpływ A' }), { action: 'existing', categoryId: 'I1' }],
    [
      categoryKeyId({ kind: 'expense', name: 'Wydatek A' }),
      { action: 'existing', categoryId: 'E1' },
    ],
    [categoryKeyId({ kind: 'savings', name: 'Oszczędność Z' }), { action: 'create' }],
    [categoryKeyId({ kind: 'expense', name: 'Wydatek Pominięty' }), { action: 'skip' }],
    [categoryKeyId({ kind: 'income', name: 'Wpływ Nowy' }), { action: 'create' }],
  ]);
}

function build() {
  return buildTransactionImport({
    sheet: SHEET,
    mapping: MAPPING,
    resolutions: resolutions(),
    categories: FIXTURE_CATEGORIES,
    transactions: FIXTURE_TRANSACTIONS,
  });
}

describe('buildTransactionImport', () => {
  it('counts rows by outcome', () => {
    expect(build().counts).toEqual({
      dataRows: 7,
      valid: 3,
      invalid: 3,
      skipped: 1,
      empty: 1,
      duplicates: 1,
    });
  });

  it('reports every issue of a row with Excel row numbers, sorted by row and field', () => {
    expect(build().issues).toEqual([
      { row: 6, field: 'date', code: 'invalidDate' },
      { row: 6, field: 'kind', code: 'invalidKind' },
      { row: 6, field: 'category', code: 'required' },
      { row: 6, field: 'amount', code: 'mustBePositive' },
      { row: 9, field: 'amount', code: 'mustBePositive' },
      { row: 10, field: 'category', code: 'tooLong' },
      { row: 10, field: 'details', code: 'tooLong' },
    ]);
  });

  it('builds drafts for valid rows and flags duplicates of existing transactions', () => {
    expect(build().drafts).toEqual([
      {
        row: 3,
        date: '2026-01-26',
        kind: 'income',
        categoryKey: { kind: 'income', name: 'Wpływ A' },
        amountMinor: 520_000,
        duplicateOfExisting: true,
      },
      {
        row: 4,
        date: '2026-02-10',
        kind: 'expense',
        categoryKey: { kind: 'expense', name: 'wydatek a' },
        amountMinor: 123_450,
        details: 'Pozycja A',
        duplicateOfExisting: false,
      },
      {
        row: 7,
        date: '2026-12-24',
        kind: 'savings',
        categoryKey: { kind: 'savings', name: 'Oszczędność Z' },
        amountMinor: 10_025,
        duplicateOfExisting: false,
      },
    ]);
  });

  it('lists unique category keys in order of first appearance, including invalid and skipped rows', () => {
    expect(build().categoryKeys).toEqual([
      { kind: 'income', name: 'Wpływ A' },
      { kind: 'expense', name: 'wydatek a' },
      { kind: 'savings', name: 'Oszczędność Z' },
      { kind: 'expense', name: 'Wydatek Pominięty' },
      { kind: 'income', name: 'Wpływ Nowy' },
    ]);
  });

  it('lists only created categories used by valid rows', () => {
    expect(build().newCategories).toEqual([{ kind: 'savings', name: 'Oszczędność Z' }]);
  });

  it('falls back to suggested resolutions for keys missing from the map', () => {
    const report = buildTransactionImport({
      sheet: SHEET,
      mapping: MAPPING,
      resolutions: new Map(),
      categories: FIXTURE_CATEGORIES,
      transactions: [],
    });
    expect(report.counts).toMatchObject({ skipped: 0, invalid: 4, duplicates: 0 });
    expect(report.issues).toContainEqual({ row: 8, field: 'amount', code: 'invalidAmount' });
    expect(report.newCategories).toEqual([{ kind: 'savings', name: 'Oszczędność Z' }]);
  });

  it('is pure and deterministic', () => {
    const frozen = structuredClone(SHEET);
    Object.freeze(frozen);
    frozen.rows.forEach((row) => Object.freeze(row));
    const input = {
      sheet: frozen,
      mapping: MAPPING,
      resolutions: resolutions(),
      categories: FIXTURE_CATEGORIES,
      transactions: FIXTURE_TRANSACTIONS,
    };
    expect(buildTransactionImport(input)).toEqual(buildTransactionImport(input));
    expect(frozen).toEqual(SHEET);
  });

  it('takes negative amounts without sign when absoluteAmounts is set (D24)', () => {
    const sheet: RawSheet = {
      name: 'Arkusz',
      rows: [
        ['Date', 'Type', 'Category', 'Amount'],
        ['2026-03-01', 'Expense', 'Wydatek A', -12.5],
        ['2026-03-02', 'Expense', 'Wydatek A', 0],
      ],
    };
    const input = {
      sheet,
      mapping: { headerRow: 0, columns: { date: 0, kind: 1, category: 2, amount: 3 } },
      resolutions: new Map<string, CategoryResolution>(),
      categories: FIXTURE_CATEGORIES,
      transactions: [],
    };
    expect(buildTransactionImport(input).counts.valid).toBe(0);
    const report = buildTransactionImport({ ...input, absoluteAmounts: true });
    expect(report.drafts.map((d) => d.amountMinor)).toEqual([1250]);
    expect(report.issues).toEqual([{ row: 3, field: 'amount', code: 'mustBePositive' }]);
  });
});
