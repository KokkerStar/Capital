import { describe, expect, it } from 'vitest';
import { parsePlanSheet } from './plan';
import type { RawCell } from './types';

const MONTHS_2026 = ['2026-01-01', '2026-02-01', '2026-03-01'];
const sheet = (rows: RawCell[][]) => ({ name: 'Plan', rows });
const plain = (result: ReturnType<typeof parsePlanSheet>) =>
  result?.categories.map((c) => [c.kind, c.name, Object.fromEntries(c.amounts)]);

describe('parsePlanSheet', () => {
  it('reads sections with date headers and skips totals, notes and template rows', () => {
    const result = parsePlanSheet(
      sheet([
        ['Budget Planning'],
        [null, 'To be allocated:', null, 10, 20, 30, 60],
        [null, 'Income', null, ...MONTHS_2026, 2026, '2027-01-01', '2027-02-01'],
        [null, ' Wpływ  A ', null, 100, 200.5, 0, 300.5, null, null],
        [null, 'Wpływ B', null, null, '-', null, 0, null, null],
        [null, 'Enter Income Category…', null, null, null, null, 0, null, null],
        [null, null, null, null, null, null, 0, null, null],
        [null, 'Total', null, 100, 200.5, 0, 300.5, 0, 0],
        [null, 'Notatka', null, 5, 5, 5],
        [null, 'Expenses', null, ...MONTHS_2026, 2026],
        [null, 'Wydatek C', null, 33.333333, null, null, 33.33],
        [null, 'Total', null, 33.33, 0, 0, 33.33],
      ]),
      2030,
    );

    expect(plain(result)).toEqual([
      ['income', 'Wpływ A', { '2026-01': 10_000, '2026-02': 20_050 }],
      ['income', 'Wpływ B', {}],
      ['expense', 'Wydatek C', { '2026-01': 3333 }],
    ]);
    expect(result).toMatchObject({ yearAssumed: false, years: [2026], issues: [] });
  });

  it('uses the given year for month names in Polish and English', () => {
    const result = parsePlanSheet(
      sheet([
        ['Oszczędności', 'sty', 'Luty', 'Mar', 'Suma'],
        ['Cel A', '1 000,50 zł', null, 5, 1005.5],
      ]),
      2026,
    );
    expect(plain(result)).toEqual([['savings', 'Cel A', { '2026-01': 100_050, '2026-03': 500 }]]);
    expect(result).toMatchObject({ yearAssumed: true, years: [2026] });
  });

  it('keeps every year that has amounts', () => {
    const result = parsePlanSheet(
      sheet([
        ['Income', '2026-12-01', '2027-01-01', '2028-01-01'],
        ['Wpływ A', 1, 2, null],
      ]),
      2026,
    );
    expect(result?.years).toEqual([2026, 2027]);
  });

  it('reports wrong cells and keeps the rest of the row', () => {
    const result = parsePlanSheet(
      sheet([
        ['Expenses', ...MONTHS_2026],
        ['Wydatek A', 10, -5, '#REF!'],
        [null, 7, null, null],
        ['x'.repeat(200), 1, 1, 1],
      ]),
      2026,
    );
    expect(plain(result)).toEqual([['expense', 'Wydatek A', { '2026-01': 1000 }]]);
    expect(result?.issues).toEqual([
      { row: 2, code: 'negative', month: '2026-02' },
      { row: 2, code: 'invalidAmount', month: '2026-03' },
      { row: 3, code: 'missingName' },
      { row: 4, code: 'tooLong' },
    ]);
  });

  it('adds up a repeated name within one kind', () => {
    const result = parsePlanSheet(
      sheet([
        ['Expenses', ...MONTHS_2026],
        ['Wydatek A', 1, null, null],
        ['wydatek a', 2, 3, null],
      ]),
      2026,
    );
    expect(plain(result)).toEqual([['expense', 'Wydatek A', { '2026-01': 300, '2026-02': 300 }]]);
  });

  it('returns null for a transaction list and for a header without categories', () => {
    expect(
      parsePlanSheet(
        sheet([
          ['Date', 'Type', 'Category', 'Amount'],
          ['2026-12-01', 'Income', 'Wpływ A', 5],
        ]),
        2026,
      ),
    ).toBeNull();
    expect(parsePlanSheet(sheet([['Income', ...MONTHS_2026]]), 2026)).toBeNull();
  });
});
