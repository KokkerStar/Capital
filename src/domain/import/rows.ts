import type { RawCell } from './types';

function normalize(cell: RawCell): RawCell {
  if (typeof cell === 'string') {
    const trimmed = cell.trim();
    return trimmed === '' ? null : trimmed;
  }
  return cell;
}

/** Przycina puste wiersze i kolumny na końcu, zamienia '' na null, trimuje tekst. */
export function trimRows(rows: readonly RawCell[][]): RawCell[][] {
  const normalized = rows.map((row) => row.map(normalize));
  let width = 0;
  let height = 0;
  normalized.forEach((row, rowIndex) => {
    for (let col = row.length - 1; col >= 0; col--) {
      if (row[col] !== null) {
        width = Math.max(width, col + 1);
        height = rowIndex + 1;
        break;
      }
    }
  });
  return normalized.slice(0, height).map((row) => {
    const out = row.slice(0, width);
    while (out.length < width) {
      out.push(null);
    }
    return out;
  });
}

/** Typ pliku po rozszerzeniu (bez rozróżniania wielkości liter). */
export function importSourceOf(fileName: string): 'xlsx' | 'csv' | null {
  const match = /\.([^./\\]+)$/.exec(fileName);
  const ext = match?.[1]?.toLowerCase();
  if (ext === 'xlsx') return 'xlsx';
  if (ext === 'csv') return 'csv';
  return null;
}
