import type { BudgetKind } from '../budget/types';
import { validateBudgetCategory } from '../budget/validation';
import { isAmountMinor } from '../shared/money';
import { monthOf, type IsoMonth } from '../shared/months';
import { categoryKeyId, normalizeCategoryName } from './categories';
import { parseImportAmount, parseImportDate, parseImportKind } from './cells';
import type { ImportCategoryKey, RawCell, RawSheet } from './types';

/** Kategoria planu z arkusza: kwoty > 0 dla miesięcy ze wszystkich lat w pliku. */
export interface PlanImportCategory extends ImportCategoryKey {
  amounts: ReadonlyMap<IsoMonth, number>;
}

export type PlanImportIssueCode = 'missingName' | 'tooLong' | 'invalidAmount' | 'negative';

/** row: numer wiersza od 1, jak w Excelu; month: tylko dla błędnej kwoty. */
export interface PlanImportIssue {
  row: number;
  code: PlanImportIssueCode;
  month?: IsoMonth;
}

export interface PlanSheet {
  /** Nagłówki to same nazwy miesięcy, więc rok podał wywołujący. */
  yearAssumed: boolean;
  /** Lata z kwotami; gdy nie ma żadnych, wszystkie lata z nagłówków. */
  years: number[];
  categories: PlanImportCategory[];
  issues: PlanImportIssue[];
}

const MIN_HEADER_MONTHS = 3;
const TOTAL_NAMES = new Set(['total', 'razem', 'suma', 'ogółem']);
/** Puste wiersze szablonu, np. „Enter Income Category…”. */
const PLACEHOLDER_RE = /^enter\b.*\bcategory\b/i;
const EMPTY_AMOUNT_RE = /^[-–—]?$/;

const MONTH_PREFIXES: readonly (readonly string[])[] = [
  ['jan', 'sty'],
  ['feb', 'lut'],
  ['mar'],
  ['apr', 'kwi'],
  ['may', 'maj'],
  ['jun', 'cze'],
  ['jul', 'lip'],
  ['aug', 'sie'],
  ['sep', 'wrz'],
  ['oct', 'paź', 'paz'],
  ['nov', 'lis'],
  ['dec', 'gru'],
];
const MONTH_NAME_RE = /^\p{L}{3,12}\.?$/u;

interface Header {
  kind: BudgetKind;
  nameColumn: number;
  months: { column: number; month: IsoMonth }[];
  yearAssumed: boolean;
}

function monthNumber(cell: RawCell): number | null {
  if (typeof cell !== 'string' || !MONTH_NAME_RE.test(cell.trim())) {
    return null;
  }
  const prefix = cell.trim().toLocaleLowerCase('pl').slice(0, 3);
  const index = MONTH_PREFIXES.findIndex((prefixes) => prefixes.includes(prefix));
  return index === -1 ? null : index + 1;
}

function readHeader(row: readonly RawCell[], assumedYear: number): Header | null {
  const nameColumn = row.findIndex((cell) => parseImportKind(cell) !== null);
  if (nameColumn === -1) {
    return null;
  }
  const months: Header['months'] = [];
  const seen = new Set<IsoMonth>();
  let yearAssumed = false;
  for (let column = nameColumn + 1; column < row.length; column += 1) {
    const cell = row[column] ?? null;
    // Liczba w nagłówku to kolumna sumy za rok (np. 2026), nie data.
    const date = typeof cell === 'string' ? parseImportDate(cell) : null;
    const number = date === null ? monthNumber(cell) : null;
    const month =
      date !== null
        ? monthOf(date)
        : number !== null
          ? `${String(assumedYear).padStart(4, '0')}-${String(number).padStart(2, '0')}`
          : null;
    if (month !== null && !seen.has(month)) {
      seen.add(month);
      months.push({ column, month });
      yearAssumed ||= date === null;
    }
  }
  return months.length >= MIN_HEADER_MONTHS
    ? { kind: parseImportKind(row[nameColumn]!)!, nameColumn, months, yearAssumed }
    : null;
}

/** Kwota planu w groszach; pusta komórka, „-” i zero to 0. Ułamki groszy z formuł są zaokrąglane. */
function readAmount(cell: RawCell): number | 'invalidAmount' | 'negative' {
  if (cell === null || (typeof cell === 'string' && EMPTY_AMOUNT_RE.test(cell.trim()))) {
    return 0;
  }
  if (typeof cell === 'number') {
    const minor = Math.round(cell * 100);
    if (!isAmountMinor(minor)) {
      return 'invalidAmount';
    }
    return minor < 0 ? 'negative' : Math.abs(minor);
  }
  const parsed = parseImportAmount(cell);
  if (parsed.ok) {
    return parsed.value;
  }
  if (parsed.error === 'invalidAmount') {
    return 'invalidAmount';
  }
  return parseImportAmount(cell, { absolute: true }).ok ? 'negative' : 0;
}

/**
 * Plan roczny z arkusza (T27, D30): sekcje zaczynają się wierszem z rodzajem (Income / Wydatki…)
 * i miesiącami, a kończą wierszem sumy. `null`, gdy arkusz nie ma takiego układu.
 * Powtórzona nazwa w tej samej sekcji: kwoty się sumują.
 */
export function parsePlanSheet(sheet: RawSheet, assumedYear: number): PlanSheet | null {
  const categories = new Map<
    string,
    { kind: BudgetKind; name: string; amounts: Map<IsoMonth, number> }
  >();
  const issues: PlanImportIssue[] = [];
  const headerYears = new Set<number>();
  let yearAssumed = false;
  let found = false;
  let section: Header | null = null;

  sheet.rows.forEach((row, index) => {
    const header = readHeader(row, assumedYear);
    if (header) {
      section = header;
      found = true;
      yearAssumed ||= header.yearAssumed;
      header.months.forEach(({ month }) => headerYears.add(Number(month.slice(0, 4))));
      return;
    }
    if (!section) {
      return;
    }

    const { kind, nameColumn, months }: Header = section;
    const rowNumber = index + 1;
    const nameCell = row[nameColumn] ?? null;
    const name = nameCell === null ? '' : normalizeCategoryName(String(nameCell));
    if (TOTAL_NAMES.has(name.toLocaleLowerCase('pl'))) {
      section = null;
      return;
    }

    const amounts = new Map<IsoMonth, number>();
    const rowIssues: PlanImportIssue[] = [];
    for (const { column, month } of months) {
      const amount = readAmount(row[column] ?? null);
      if (typeof amount === 'string') {
        rowIssues.push({ row: rowNumber, code: amount, month });
      } else if (amount > 0) {
        amounts.set(month, amount);
      }
    }

    if (name === '' || PLACEHOLDER_RE.test(name)) {
      if (amounts.size > 0) {
        issues.push({ row: rowNumber, code: 'missingName' });
      }
      return;
    }
    if (!validateBudgetCategory({ kind, name }).ok) {
      issues.push({ row: rowNumber, code: 'tooLong' });
      return;
    }

    issues.push(...rowIssues);
    const id = categoryKeyId({ kind, name });
    const existing = categories.get(id);
    if (!existing) {
      categories.set(id, { kind, name, amounts });
      return;
    }
    amounts.forEach((amount, month) => {
      existing.amounts.set(month, (existing.amounts.get(month) ?? 0) + amount);
    });
  });

  if (!found || categories.size === 0) {
    return null;
  }

  const usedYears = new Set<number>();
  for (const category of categories.values()) {
    for (const month of category.amounts.keys()) {
      usedYears.add(Number(month.slice(0, 4)));
    }
  }
  return {
    yearAssumed,
    years: [...(usedYears.size > 0 ? usedYears : headerYears)].sort((a, b) => a - b),
    categories: [...categories.values()],
    issues,
  };
}
