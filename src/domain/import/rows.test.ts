import { describe, expect, it } from 'vitest';
import { importSourceOf, trimRows } from './rows';

describe('trimRows', () => {
  it('trims trailing empty rows and columns and normalizes empty strings', () => {
    expect(
      trimRows([
        [' Data ', 'Kwota', '', null],
        ['2026-12-01', 100, '  ', null],
        ['', null, '', ''],
        [null],
      ]),
    ).toEqual([
      ['Data', 'Kwota'],
      ['2026-12-01', 100],
    ]);
  });

  it('pads short rows to the widest used column and keeps inner nulls', () => {
    expect(trimRows([['a'], [null, null, 'c'], [true]])).toEqual([
      ['a', null, null],
      [null, null, 'c'],
      [true, null, null],
    ]);
  });

  it('returns [] for all-empty input', () => {
    expect(trimRows([['', null], []])).toEqual([]);
  });
});

describe('importSourceOf', () => {
  it('recognizes xlsx and csv case-insensitively', () => {
    expect(importSourceOf('Plan.XLSX')).toBe('xlsx');
    expect(importSourceOf('eksport.csv')).toBe('csv');
  });

  it('rejects other extensions and names without one', () => {
    expect(importSourceOf('stary.xls')).toBeNull();
    expect(importSourceOf('kopia.json')).toBeNull();
    expect(importSourceOf('plik')).toBeNull();
    expect(importSourceOf('katalog.csv/plik')).toBeNull();
  });
});
