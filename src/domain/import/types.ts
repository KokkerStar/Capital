/** Komórka po normalizacji: daty jako ISO `YYYY-MM-DD`, puste jako null. */
export type RawCell = string | number | boolean | null;

export interface RawSheet {
  name: string;
  rows: RawCell[][];
}

export interface RawWorkbook {
  source: 'xlsx' | 'csv';
  fileName: string;
  sheets: RawSheet[];
}

export type ImportParseError = 'unsupportedType' | 'tooLarge' | 'empty' | 'unreadable';

export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
/** Limit wierszy na arkusz. */
export const MAX_IMPORT_ROWS = 50_000;
