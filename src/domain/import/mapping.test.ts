import { describe, expect, it } from 'vitest';
import { guessColumnMapping, isMappingComplete } from './mapping';
import type { RawSheet } from './types';

const sheet = (rows: RawSheet['rows']): RawSheet => ({ name: 'Arkusz', rows });

describe('guessColumnMapping', () => {
  it('finds an English header below a title, ignoring computed columns', () => {
    const result = guessColumnMapping(
      sheet([
        ['Budget Tracking', null, null, null, null, null, null],
        [null, null, null, null, null, null, null],
        ['Date', 'Type', 'Category', 'Amount', 'Details', 'Balance', 'Effective Date'],
        ['2026-12-01', 'Income', 'Wpływ A', 100, null, 100, '2026-12-01'],
      ]),
    );
    expect(result).toEqual({
      headerRow: 2,
      columns: { date: 0, kind: 1, category: 2, amount: 3, details: 4 },
    });
  });

  it('recognizes Polish headers in another order, case-insensitively', () => {
    expect(guessColumnMapping(sheet([[' KWOTA ', 'kategoria', 'Opis', 'Rodzaj', 'Data']]))).toEqual(
      {
        headerRow: 0,
        columns: { amount: 0, category: 1, details: 2, kind: 3, date: 4 },
      },
    );
  });

  it('keeps the first column when a field appears twice', () => {
    expect(guessColumnMapping(sheet([['Data', 'Kwota', 'Kategoria', 'Kwota']]))?.columns).toEqual({
      date: 0,
      amount: 1,
      category: 2,
    });
  });

  it('returns null without a header of at least 3 known fields in the first 20 rows', () => {
    expect(guessColumnMapping(sheet([['Data', 'Kwota', 'Saldo']]))).toBeNull();
    expect(guessColumnMapping(sheet([]))).toBeNull();
    const late = [
      ...Array.from({ length: 20 }, () => [null]),
      ['Data', 'Typ', 'Kategoria', 'Kwota'],
    ];
    expect(guessColumnMapping(sheet(late))).toBeNull();
  });
});

describe('isMappingComplete', () => {
  it('requires date, kind, category and amount in distinct columns', () => {
    expect(
      isMappingComplete({ headerRow: 0, columns: { date: 0, kind: 1, category: 2, amount: 3 } }),
    ).toBe(true);
    expect(isMappingComplete({ headerRow: 0, columns: { date: 0, kind: 1, category: 2 } })).toBe(
      false,
    );
    expect(
      isMappingComplete({
        headerRow: 0,
        columns: { date: 0, kind: 1, category: 2, amount: 3, details: 3 },
      }),
    ).toBe(false);
  });
});
