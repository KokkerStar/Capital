import { describe, expect, it } from 'vitest';
import { parseImportAmount, parseImportDate, parseImportKind } from './cells';

describe('parseImportDate', () => {
  it.each([
    ['2026-12-24', '2026-12-24'],
    ['24.12.2026', '2026-12-24'],
    ['1/2/2026', '2026-02-01'],
    ['5-3-2026', '2026-03-05'],
    [46380, '2026-12-24'],
    [1, '1900-01-01'],
    [61, '1900-03-01'],
  ])('%s → %s', (cell, expected) => {
    expect(parseImportDate(cell)).toBe(expected);
  });

  it.each([
    ['31.02.2026'],
    ['2026-02-30'],
    ['jutro'],
    [true],
    [null],
    [0],
    [46380.5],
    [60],
    [3_000_000],
  ])('%s → null', (cell) => {
    expect(parseImportDate(cell)).toBeNull();
  });
});

describe('parseImportAmount', () => {
  it.each([
    [1234.5, 123_450],
    [0.1 + 0.2, 30],
    [100, 10_000],
    ['1 234,56 zł', 123_456],
    ['1\u00a0234,56\u00a0zł', 123_456],
    ['12.5 PLN', 1250],
    ['7', 700],
  ])('%s → %i groszy', (cell, expected) => {
    expect(parseImportAmount(cell)).toEqual({ ok: true, value: expected });
  });

  it.each([
    [0, 'mustBePositive'],
    [-5, 'mustBePositive'],
    ['-5,00', 'mustBePositive'],
    ['0', 'mustBePositive'],
    ['1234,567', 'invalidAmount'],
    [1.005, 'invalidAmount'],
    ['abc', 'invalidAmount'],
    [null, 'invalidAmount'],
    [true, 'invalidAmount'],
    [Number.MAX_SAFE_INTEGER, 'invalidAmount'],
  ])('%s → %s', (cell, code) => {
    expect(parseImportAmount(cell)).toEqual({ ok: false, error: code });
  });
});

describe('parseImportAmount with absolute (D24)', () => {
  it.each([
    ['-12,50', 1250],
    [-12.5, 1250],
    ['-1 234,56 zł', 123_456],
    [7, 700],
  ])('%s → %i groszy', (cell, expected) => {
    expect(parseImportAmount(cell, { absolute: true })).toEqual({ ok: true, value: expected });
  });

  it.each([[0], ['0'], ['abc']])('%s stays an error', (cell) => {
    expect(parseImportAmount(cell, { absolute: true }).ok).toBe(false);
  });
});

describe('parseImportKind', () => {
  it.each([
    ['Income', 'income'],
    ['wpływy', 'income'],
    ['PRZYCHÓD', 'income'],
    ['Expenses', 'expense'],
    ['wydatek', 'expense'],
    [' Savings ', 'savings'],
    ['Oszczędności', 'savings'],
  ])('%s → %s', (cell, expected) => {
    expect(parseImportKind(cell)).toBe(expected);
  });

  it.each([['Inne'], [''], [null], [1]])('%s → null', (cell) => {
    expect(parseImportKind(cell)).toBeNull();
  });
});
