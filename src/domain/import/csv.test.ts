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

  it('skips a UTF-8 BOM and blank lines', () => {
    expect(parseCsv('\uFEFFWpływ A;Oszczędność C\n\n;\nx;y\n')).toEqual([
      ['Wpływ A', 'Oszczędność C'],
      ['x', 'y'],
    ]);
  });

  it('returns [] for empty text or only blank lines', () => {
    expect(parseCsv('')).toEqual([]);
    expect(parseCsv('\r\n\n  \n')).toEqual([]);
  });

  it('keeps an explicitly quoted empty field as an empty string', () => {
    expect(parseCsv('a;"";c')).toEqual([['a', '', 'c']]);
  });
});
