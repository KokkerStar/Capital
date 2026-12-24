import type { BudgetKind } from '../budget/types';
import type { IsoDate } from '../shared/dates';
import type { RecordMeta } from '../shared/record';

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

export type ImportField = 'date' | 'kind' | 'category' | 'amount' | 'details';

/** headerRow: indeks (od 0) wiersza nagłówka; columns: indeks kolumny dla pola. */
export interface ColumnMapping {
  headerRow: number;
  columns: Partial<Record<ImportField, number>>;
}

/** Klucz kategorii z pliku: rodzaj + nazwa (porównanie bez wielkości liter i zbędnych spacji). */
export interface ImportCategoryKey {
  kind: BudgetKind;
  name: string;
}

export type CategoryResolution =
  { action: 'existing'; categoryId: string } | { action: 'create' } | { action: 'skip' };

export type ImportIssueCode =
  'required' | 'invalidDate' | 'invalidKind' | 'invalidAmount' | 'mustBePositive' | 'tooLong';

/** row: numer wiersza w arkuszu od 1, jak w Excelu. */
export interface ImportRowIssue {
  row: number;
  field: ImportField;
  code: ImportIssueCode;
}

export interface ImportTransactionDraft {
  row: number;
  date: IsoDate;
  kind: BudgetKind;
  categoryKey: ImportCategoryKey;
  amountMinor: number;
  details?: string;
  duplicateOfExisting: boolean;
}

export interface TransactionImportReport {
  drafts: ImportTransactionDraft[];
  issues: ImportRowIssue[];
  categoryKeys: ImportCategoryKey[];
  newCategories: ImportCategoryKey[];
  counts: {
    dataRows: number;
    valid: number;
    invalid: number;
    skipped: number;
    empty: number;
    duplicates: number;
  };
}

/** Paczka importu (T20, D23): rekord store'u `importBatches`. */
export interface ImportBatch extends Omit<RecordMeta, 'importBatchId'> {
  source: 'xlsx' | 'csv';
  fileName: string;
  /** ISO date-time z `deps.now()`. */
  importedAt: string;
  counts: { transactions: number; categories: number };
  /** Nazwa pliku kopii zapasowej pobranej przed importem. */
  backupRef: string;
}
