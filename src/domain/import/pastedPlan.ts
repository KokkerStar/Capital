import type { BudgetKind } from '../budget/types';
import { normalizeCategoryName } from './categories';
import { parseImportKind } from './cells';
import { parseCsv } from './csv';
import { parseHeaderMonth, parsePlanSheet, type PlanSheet } from './plan';
import { trimRows } from './rows';
import type { RawCell } from './types';

export interface PastedPlanOptions {
  /** Rok dla tabel bez roku w nagłówkach. */
  year: number;
  /** Grupa dla tabel, które jej nie podają. */
  kind: BudgetKind;
  /** Miesiąc (1–12) pierwszej kolumny z kwotami, gdy nie ma nagłówka z miesiącami. */
  firstMonth: number;
}

export interface PastedPlan extends PlanSheet {
  /** Tabela nie mówi, do której grupy należą kategorie. */
  needsKind: boolean;
  /** Tabela nie ma nagłówka z miesiącami. */
  needsFirstMonth: boolean;
}

const MIN_TRANSPOSED_MONTHS = 3;
const DASH_RE = /^[-–—]$/;

/**
 * Liczba z tekstu skopiowanej komórki, także sformatowana: `1 125,00 zł`, `1,125`, `1.125,50`,
 * `(475)`. Kwoty mają najwyżej 2 miejsca po przecinku, więc separator przed dokładnie trzema
 * cyframi oddziela tysiące.
 */
export function parsePastedAmount(cell: string): number | null {
  let text = cell.replace(/zł|pln/gi, '').replace(/[\s\u00a0\u202f'’]/g, '');
  let sign = 1;
  if (/^\(.+\)$/.test(text)) {
    sign = -1;
    text = text.slice(1, -1);
  }
  text = text.replace(/^[−–]/, '-');
  if (!/^[-+]?\d[\d.,]*$/.test(text)) {
    return null;
  }

  const separators = text.replace(/[^.,]/g, '');
  const last = Math.max(text.lastIndexOf('.'), text.lastIndexOf(','));
  let decimalAt = -1;
  if (new Set(separators).size === 2) {
    decimalAt = last;
  } else if (separators.length === 1) {
    const thousands = text.length - last - 1 === 3 && !/^[-+]?0/.test(text);
    decimalAt = thousands ? -1 : last;
  }
  const whole = decimalAt === -1 ? text : text.slice(0, decimalAt);
  const fraction = decimalAt === -1 ? '' : text.slice(decimalAt + 1);
  if (!/^[-+]?(\d+|\d{1,3}([.,]\d{3})+)$/.test(whole) || !/^\d*$/.test(fraction)) {
    return null;
  }
  // „01.2026” to miesiąc, a nie kwota.
  if (/^[-+]?0\d/.test(whole)) {
    return null;
  }
  const value = Number(`${whole.replace(/[.,]/g, '')}.${fraction || '0'}`);
  return Number.isFinite(value) ? sign * value : null;
}

function isMonth(cell: RawCell): boolean {
  return parseHeaderMonth(cell, 2000) !== null;
}

function transpose(rows: RawCell[][]): RawCell[][] {
  return (rows[0] ?? []).map((_, column) => rows.map((row) => row[column] ?? null));
}

/** Pierwsza kolumna z nazwami, czyli z tekstem, który nie jest kwotą, kreską ani miesiącem. */
function findNameColumn(rows: RawCell[][]): number {
  const width = rows[0]?.length ?? 0;
  for (let column = 0; column < width; column += 1) {
    const isName = rows.some((row) => {
      const cell = row[column];
      return (
        typeof cell === 'string' &&
        !isMonth(cell) &&
        !DASH_RE.test(cell) &&
        parsePastedAmount(cell) === null
      );
    });
    if (isName) {
      return column;
    }
  }
  return -1;
}

/** Ostatnia kolumna jest sumą poprzednich, więc nie jest miesiącem. */
function endsWithTotal(rows: RawCell[][], first: number): boolean {
  const last = (rows[0]?.length ?? 0) - 1;
  if (last - first < 2) {
    return false;
  }
  let compared = 0;
  const matches = rows.every((row) => {
    const values = row.slice(first).map((cell) => (typeof cell === 'number' ? cell : 0));
    const total = values.pop()!;
    const sum = values.reduce((acc, value) => acc + value, 0);
    compared += total !== 0 ? 1 : 0;
    // Kopiowane są kwoty zaokrąglone do wyświetlania, stąd tolerancja na każdą kolumnę.
    return Math.abs(total - sum) <= values.length * 0.5;
  });
  return matches && compared > 0;
}

/**
 * Plan z tabeli skopiowanej z Excela lub Arkuszy Google (T28, D31). Rozpoznaje grupy i miesiące,
 * jeśli są w tabeli; resztę bierze z `options`. `null`, gdy nie ma żadnej kategorii.
 */
export function parsePastedPlan(text: string, options: PastedPlanOptions): PastedPlan | null {
  let source = trimRows(parseCsv(text, '\t'));
  if (source.length === 0) {
    return null;
  }

  // Miesiące w wierszach, kategorie w kolumnach: obróć.
  const firstColumn = (source[0] ?? []).findIndex((_, column) =>
    source.some((row) => row[column] !== null),
  );
  const monthRows = source.filter((row) => isMonth(row[firstColumn] ?? null)).length;
  if (monthRows >= MIN_TRANSPOSED_MONTHS) {
    source = transpose(source);
  }

  const rows = source.map((row) =>
    row.map((cell) => (typeof cell === 'string' ? (parsePastedAmount(cell) ?? cell) : cell)),
  );

  const complete = parsePlanSheet({ name: '', rows }, options.year, 1);
  if (complete) {
    return { ...complete, needsKind: false, needsFirstMonth: false };
  }

  const nameColumn = findNameColumn(source);
  if (nameColumn === -1) {
    return null;
  }
  const firstAmountRow = rows.findIndex(
    (row) =>
      !row.some(isMonth) &&
      typeof row[nameColumn] === 'string' &&
      row.slice(nameColumn + 1).some((cell) => typeof cell === 'number'),
  );
  const headerRow = rows.findIndex(
    (row, index) =>
      (firstAmountRow === -1 || index < firstAmountRow) && row.slice(nameColumn + 1).some(isMonth),
  );

  const body = headerRow === -1 ? rows : rows.slice(headerRow + 1);
  const firstName = body.map((row) => row[nameColumn] ?? null).find((cell) => cell !== null);
  const needsKind =
    typeof firstName !== 'string' || parseImportKind(normalizeCategoryName(firstName)) === null;

  if (headerRow !== -1) {
    const withKind = rows.map((row, index) =>
      index === headerRow
        ? row.map((cell, column) =>
            column === nameColumn ? options.kind : column < nameColumn ? null : cell,
          )
        : row,
    );
    const plan = parsePlanSheet({ name: '', rows: withKind }, options.year, 1);
    return plan && { ...plan, needsKind, needsFirstMonth: false };
  }

  const width = rows[0]!.length;
  let first = nameColumn + 1;
  while (
    first < width &&
    !rows.some(
      (row, index) =>
        typeof row[first] === 'number' || DASH_RE.test(String(source[index]![first] ?? '')),
    )
  ) {
    first += 1;
  }
  const end = endsWithTotal(rows, first) ? width - 1 : width;
  const header: RawCell[] = Array.from({ length: Math.max(width, first + 1) }, (_, column) => {
    const month = options.firstMonth + column - first;
    return (column >= first && column < end && month <= 12) || column === first
      ? `${String(options.year).padStart(4, '0')}-${String(month).padStart(2, '0')}-01`
      : null;
  });
  header[nameColumn] = options.kind;
  const plan = parsePlanSheet({ name: '', rows: [header, ...rows] }, options.year, 1);
  return (
    plan && {
      ...plan,
      yearAssumed: true,
      issues: plan.issues.map((issue) => ({ ...issue, row: issue.row - 1 })),
      needsKind,
      needsFirstMonth: first < width,
    }
  );
}
