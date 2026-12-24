import type { ColumnMapping, ImportField, RawCell, RawSheet } from './types';

export const REQUIRED_IMPORT_FIELDS: readonly ImportField[] = [
  'date',
  'kind',
  'category',
  'amount',
];

const HEADER_SCAN_ROWS = 20;
const MIN_HEADER_FIELDS = 3;

/** Nagłówki pl/en. Balance / Saldo / Effective Date / Data efektywna nie są tu, więc są ignorowane. */
const HEADER_ALIASES: Record<string, ImportField> = {
  date: 'date',
  data: 'date',
  type: 'kind',
  typ: 'kind',
  rodzaj: 'kind',
  category: 'category',
  kategoria: 'category',
  amount: 'amount',
  kwota: 'amount',
  details: 'details',
  opis: 'details',
  szczegóły: 'details',
  notatka: 'details',
};

function headerField(cell: RawCell): ImportField | undefined {
  return typeof cell === 'string' ? HEADER_ALIASES[cell.trim().toLocaleLowerCase('pl')] : undefined;
}

/** Pierwszy wiersz (z pierwszych 20) z ≥ 3 rozpoznanymi polami; przy powtórzeniu pola wygrywa pierwsza kolumna. */
export function guessColumnMapping(sheet: RawSheet): ColumnMapping | null {
  const limit = Math.min(sheet.rows.length, HEADER_SCAN_ROWS);
  for (let rowIndex = 0; rowIndex < limit; rowIndex++) {
    const columns: Partial<Record<ImportField, number>> = {};
    sheet.rows[rowIndex]!.forEach((cell, col) => {
      const field = headerField(cell);
      if (field !== undefined && columns[field] === undefined) {
        columns[field] = col;
      }
    });
    if (Object.keys(columns).length >= MIN_HEADER_FIELDS) {
      return { headerRow: rowIndex, columns };
    }
  }
  return null;
}

export function isMappingComplete(mapping: ColumnMapping): boolean {
  const used = Object.values(mapping.columns).filter((col): col is number => col !== undefined);
  return (
    REQUIRED_IMPORT_FIELDS.every((field) => mapping.columns[field] !== undefined) &&
    new Set(used).size === used.length
  );
}
