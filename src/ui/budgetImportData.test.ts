import { describe, expect, it } from 'vitest';
import { FIXTURE_CATEGORIES } from '../domain/budget/test-fixtures';
import {
  columnLetter,
  columnOptions,
  defaultSheetIndex,
  headerRowOptions,
  resolutionOptions,
  resolutionValue,
} from './budgetImportData';
import { importIssueText, importTexts } from './texts';

describe('budgetImportData', () => {
  it('names columns like Excel', () => {
    expect([0, 1, 25, 26, 27].map(columnLetter)).toEqual(['A', 'B', 'Z', 'AA', 'AB']);
  });

  it('builds column options from the header row, using the widest row', () => {
    const sheet = {
      name: 'S',
      rows: [
        ['Tytuł', null],
        ['Date', null, ' Amount ', 12],
        [null, null, null, null, 'x'],
      ],
    };
    expect(columnOptions(sheet, 1)).toEqual([
      { value: 0, label: 'A: Date' },
      { value: 1, label: 'B' },
      { value: 2, label: 'C: Amount' },
      { value: 3, label: 'D: 12' },
      { value: 4, label: 'E' },
    ]);
  });

  it('offers create, skip and active categories of the same kind sorted by name', () => {
    const options = resolutionOptions({ kind: 'expense', name: 'x' }, FIXTURE_CATEGORIES);
    expect(options.map((o) => o.label)).toEqual([
      importTexts.createOption,
      importTexts.skipOption,
      'Wydatek A',
      'Wydatek B',
    ]);
    expect(options[2]!.resolution).toEqual({ action: 'existing', categoryId: 'E1' });
    expect(options.map((o) => resolutionValue(o.resolution))).toEqual(options.map((o) => o.value));
  });

  it('picks the first sheet with a recognizable header', () => {
    const workbook = {
      source: 'xlsx' as const,
      fileName: 'plan.xlsx',
      sheets: [
        { name: 'Budget Planning', rows: [['Income', 'Jan']] },
        { name: 'Budget Tracking', rows: [['Date', 'Type', 'Category', 'Amount']] },
      ],
    };
    expect(defaultSheetIndex(workbook)).toBe(1);
    expect(defaultSheetIndex({ ...workbook, sheets: [workbook.sheets[0]!] })).toBe(0);
  });

  it('limits header row options to the first 20 rows', () => {
    expect(
      headerRowOptions({ name: 'S', rows: Array.from({ length: 30 }, () => [1]) }),
    ).toHaveLength(20);
    expect(headerRowOptions({ name: 'S', rows: [] })).toEqual([0]);
  });

  it('formats issue messages with Excel row numbers', () => {
    expect(importIssueText(12, 'amount', 'mustBePositive')).toBe(
      'Wiersz 12: Kwota: musi być większa od zera',
    );
  });
});
