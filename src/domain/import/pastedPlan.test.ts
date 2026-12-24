import { describe, expect, it } from 'vitest';
import { parsePastedAmount, parsePastedPlan, type PastedPlanOptions } from './pastedPlan';

const OPTIONS: PastedPlanOptions = { year: 2026, kind: 'expense', firstMonth: 1 };
const tsv = (...rows: string[][]): string => rows.map((row) => row.join('\t')).join('\r\n');
const plain = (result: ReturnType<typeof parsePastedPlan>) =>
  result?.categories.map((c) => [c.kind, c.name, Object.fromEntries(c.amounts)]);

describe('parsePastedAmount', () => {
  it.each([
    ['1125', 1125],
    ['1,125', 1125],
    ['1.125', 1125],
    ['1 125,00 zł', 1125],
    ['1\u00a0125,5', 1125.5],
    ['1,125.50', 1125.5],
    ['1.125,50', 1125.5],
    ['1,234,567', 1_234_567],
    ['12,34', 12.34],
    ['0,125', 0.125],
    ['(475)', -475],
    ['-20', -20],
    ['−20', -20],
  ])('%s → %d', (text, expected) => {
    expect(parsePastedAmount(text)).toBe(expected);
  });

  it.each(['', '-', 'abc', '12,34,5', '€ 5', '10%', '#REF!', '01.2026'])('%s → null', (text) => {
    expect(parsePastedAmount(text)).toBeNull();
  });
});

describe('parsePastedPlan', () => {
  it('reads names with amounts only, from the chosen group and month', () => {
    const result = parsePastedPlan(tsv(['Zakupy', '1,125', '-'], ['Paliwo', '50', '85']), {
      ...OPTIONS,
      firstMonth: 3,
    });
    expect(plain(result)).toEqual([
      ['expense', 'Zakupy', { '2026-03': 112_500 }],
      ['expense', 'Paliwo', { '2026-03': 5000, '2026-04': 8500 }],
    ]);
    expect(result).toMatchObject({ needsKind: true, needsFirstMonth: true, yearAssumed: true });
  });

  it('skips a spacer column, a note column and a trailing total', () => {
    const result = parsePastedPlan(
      tsv(['Zakupy', 'co tydzień', '', '10', '20', '30'], ['Paliwo', '', '', '1', '2', '3']),
      OPTIONS,
    );
    expect(plain(result)).toEqual([
      ['expense', 'Zakupy', { '2026-01': 1000, '2026-02': 2000 }],
      ['expense', 'Paliwo', { '2026-01': 100, '2026-02': 200 }],
    ]);
  });

  it('drops columns after December', () => {
    const amounts = Array.from({ length: 13 }, (_, i) => String(i + 1));
    const result = parsePastedPlan(tsv(['Zakupy', ...amounts]), OPTIONS);
    expect(result?.categories[0]!.amounts.size).toBe(12);
    expect(result?.categories[0]!.amounts.get('2026-12')).toBe(1200);
  });

  it('uses a header with months, also with a year', () => {
    const result = parsePastedPlan(
      tsv(['Kategoria', 'lis 2025', 'gru 2025', 'Suma'], ['Zakupy', '5', '6', '11']),
      OPTIONS,
    );
    expect(plain(result)).toEqual([['expense', 'Zakupy', { '2025-11': 500, '2025-12': 600 }]]);
    expect(result).toMatchObject({ needsKind: true, needsFirstMonth: false, yearAssumed: false });
  });

  it('does not take category names that start like a month for a header', () => {
    const result = parsePastedPlan(tsv(['Marketing', '10'], ['Majsterkowanie', '20']), OPTIONS);
    expect(plain(result)?.map((c) => c?.[1])).toEqual(['Marketing', 'Majsterkowanie']);
  });

  it('switches groups on heading rows below one month header', () => {
    const result = parsePastedPlan(
      tsv(
        ['', 'sty', 'lut'],
        ['Wpływy', '', ''],
        ['Pensja', '5 000,00 zł', '5 000,00 zł'],
        ['Razem', '5 000,00 zł', '5 000,00 zł'],
        ['Wydatki'],
        ['Zakupy', '300', '400'],
      ),
      OPTIONS,
    );
    expect(plain(result)).toEqual([
      ['income', 'Pensja', { '2026-01': 500_000, '2026-02': 500_000 }],
      ['expense', 'Zakupy', { '2026-01': 30_000, '2026-02': 40_000 }],
    ]);
    expect(result).toMatchObject({ needsKind: false, needsFirstMonth: false });
  });

  it('reads a whole copied sheet with groups and formatted amounts', () => {
    const result = parsePastedPlan(
      tsv(
        ['Income', '', 'Jan', 'Feb', 'Mar', 'Total'],
        ['Wpływ A', '', '3,190', '-', '190', '3,380'],
        ['Total', '', '3,190', '0', '190', '3,380'],
        ['', '', '', '', '', ''],
        ['Expenses', '', 'Jan', 'Feb', 'Mar', 'Total'],
        ['Wydatek B', '', '(5)', '35', '', '35'],
      ),
      OPTIONS,
    );
    expect(plain(result)).toEqual([
      ['income', 'Wpływ A', { '2026-01': 319_000, '2026-03': 19_000 }],
      ['expense', 'Wydatek B', { '2026-02': 3500 }],
    ]);
    expect(result?.issues).toEqual([{ row: 6, code: 'negative', month: '2026-01' }]);
  });

  it('turns a table with months in rows', () => {
    const result = parsePastedPlan(
      tsv(['Miesiąc', 'Zakupy', 'Paliwo'], ['sty', '1', '2'], ['lut', '3', '4'], ['mar', '5', '']),
      OPTIONS,
    );
    expect(plain(result)).toEqual([
      ['expense', 'Zakupy', { '2026-01': 100, '2026-02': 300, '2026-03': 500 }],
      ['expense', 'Paliwo', { '2026-01': 200, '2026-02': 400 }],
    ]);
  });

  it('reports a wrong amount with the pasted row number', () => {
    const result = parsePastedPlan(tsv(['Zakupy', '10', '20'], ['Paliwo', '5', 'abc']), OPTIONS);
    expect(result?.issues).toEqual([{ row: 2, code: 'invalidAmount', month: '2026-02' }]);
  });

  it('accepts a list of names and rejects a table without names', () => {
    expect(plain(parsePastedPlan('Zakupy\nPaliwo\n', OPTIONS))).toEqual([
      ['expense', 'Zakupy', {}],
      ['expense', 'Paliwo', {}],
    ]);
    expect(parsePastedPlan(tsv(['1', '2'], ['3', '4']), OPTIONS)).toBeNull();
    expect(parsePastedPlan('  ', OPTIONS)).toBeNull();
  });
});
