import { describe, expect, it } from 'vitest';
import { parseCsv } from './csv';

describe('parseCsv', () => {
  it('detects ; as separator and keeps quoted separators, quotes and newlines', () => {
    const text = 'Data;Kwota;Opis\r\n2026-12-01;"1 234,56";"Opis; z ""cytatem""\ni nową linią"\r\n';
    expect(parseCsv(text)).toEqual([
      ['Data', 'Kwota', 'Opis'],
      ['2026-12-01', '1 234,56', 'Opis; z "cytatem"\ni nową linią'],
    ]);
  });

  it('detects , as separator with LF endings and no trailing newline', () => {
    expect(parseCsv('a,b,c\n1,,"3"')).toEqual([
      ['a', 'b', 'c'],
      ['1', null, '3'],
    ]);
  });

  it('skips a UTF-8 BOM and keeps inner blank lines so row numbers match the file', () => {
    expect(parseCsv('\uFEFFWpływ A;Oszczędność C\n\n;\nx;y\n\n;\n')).toEqual([
      ['Wpływ A', 'Oszczędność C'],
      [null],
      [null, null],
      ['x', 'y'],
    ]);
  });

  it('detects the separator from the first non-empty line', () => {
    expect(parseCsv('\r\n\r\na;b;c,d\n')).toEqual([[null], [null], ['a', 'b', 'c,d']]);
    expect(parseCsv('\r\n;\r\n')).toEqual([]);
  });

  it('returns [] for empty text or only blank lines', () => {
    expect(parseCsv('')).toEqual([]);
    expect(parseCsv('\r\n\n  \n')).toEqual([]);
  });

  it('keeps an explicitly quoted empty field as an empty string', () => {
    expect(parseCsv('a;"";c')).toEqual([['a', '', 'c']]);
  });
});
