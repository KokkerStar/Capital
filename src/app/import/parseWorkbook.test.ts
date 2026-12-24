import { describe, expect, it } from 'vitest';
import { MAX_IMPORT_BYTES } from '../../domain';
import { parseWorkbookBytes } from './parseWorkbook';
import { buildXlsx } from './test-xlsx';

function buffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

/** Synthetic workbook shaped like the reference sheet (PLAN §5); all names and amounts are made up. */
function syntheticWorkbook(): ArrayBuffer {
  return buffer(
    buildXlsx([
      {
        name: 'Budget Planning',
        rows: [
          ['Income', 'Jan', 'Feb', null, 'Total'],
          [' Wpływ A ', 5000, 5000, null, 10000],
          ['Expenses'],
          ['Wydatek B', 1200.5, 300, null, 1500.5],
          [null, null, null],
        ],
      },
      {
        name: 'Budget Tracking',
        rows: [
          ['Date', 'Type', 'Category', 'Amount', 'Details'],
          [{ date: '2026-12-01' }, 'Income', 'Wpływ A', 5000, null],
          [{ date: '2026-12-31' }, 'Savings', 'Oszczędność C', 1000, 'Opis'],
          [{ date: '2027-01-01' }, 'Expenses', 'Wydatek B', 1200.5, true],
        ],
      },
    ]),
  );
}

describe('parseWorkbookBytes', () => {
  it('reads all xlsx sheets in order with ISO dates, numbers and trimmed text', async () => {
    const result = await parseWorkbookBytes(syntheticWorkbook(), 'plan.xlsx');

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.source).toBe('xlsx');
    expect(result.value.fileName).toBe('plan.xlsx');
    expect(result.value.sheets.map((s) => s.name)).toEqual(['Budget Planning', 'Budget Tracking']);
    const [planning, tracking] = result.value.sheets;
    expect(planning!.rows[1]).toEqual(['Wpływ A', 5000, 5000, null, 10000]);
    expect(planning!.rows).toHaveLength(4);
    expect(tracking!.rows.slice(1)).toEqual([
      ['2026-12-01', 'Income', 'Wpływ A', 5000, null],
      ['2026-12-31', 'Savings', 'Oszczędność C', 1000, 'Opis'],
      ['2027-01-01', 'Expenses', 'Wydatek B', 1200.5, true],
    ]);
  });

  it('reads UTF-8 and windows-1250 CSV to the same text', async () => {
    const text = 'Data;Kategoria;Kwota\r\n2026-12-01;Oszczędność C;"1 234,56"\r\n';
    const utf8 = new TextEncoder().encode(`\uFEFF${text}`);
    const cp1250Map: Record<string, number> = { ę: 0xea, ś: 0x9c, ć: 0xe6 };
    const cp1250 = Uint8Array.from([...text].map((ch) => cp1250Map[ch] ?? ch.charCodeAt(0)));

    const a = await parseWorkbookBytes(buffer(utf8), 'eksport.csv');
    const b = await parseWorkbookBytes(buffer(cp1250), 'eksport.CSV');

    const expected = {
      source: 'csv',
      sheets: [
        {
          name: 'eksport',
          rows: [
            ['Data', 'Kategoria', 'Kwota'],
            ['2026-12-01', 'Oszczędność C', '1 234,56'],
          ],
        },
      ],
    };
    expect(a).toMatchObject({ ok: true, value: { ...expected, fileName: 'eksport.csv' } });
    expect(b).toMatchObject({ ok: true, value: { ...expected, fileName: 'eksport.CSV' } });
  });

  it('rejects unsupported type, too large file, broken zip and empty content', async () => {
    const small = buffer(new TextEncoder().encode('a;b'));

    expect(await parseWorkbookBytes(small, 'stary.xls')).toEqual({
      ok: false,
      error: 'unsupportedType',
    });
    expect(await parseWorkbookBytes(new ArrayBuffer(MAX_IMPORT_BYTES + 1), 'duzy.csv')).toEqual({
      ok: false,
      error: 'tooLarge',
    });
    expect(await parseWorkbookBytes(small, 'zepsuty.xlsx')).toEqual({
      ok: false,
      error: 'unreadable',
    });
    expect(
      await parseWorkbookBytes(
        buffer(buildXlsx([{ name: 'Pusty', rows: [[null, '  ']] }])),
        'pusty.xlsx',
      ),
    ).toEqual({ ok: false, error: 'empty' });
    expect(
      await parseWorkbookBytes(buffer(new TextEncoder().encode('\r\n;\r\n')), 'pusty.csv'),
    ).toEqual({
      ok: false,
      error: 'empty',
    });
  });
});
