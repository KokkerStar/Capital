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

const MONTH_NAMES: readonly (readonly string[])[] = [
  ['jan', 'january', 'sty', 'styczeń'],
  ['feb', 'february', 'lut', 'luty'],
  ['mar', 'march', 'marzec'],
  ['apr', 'april', 'kwi', 'kwiecień'],
  ['may', 'maj'],
  ['jun', 'june', 'cze', 'czerwiec'],
  ['jul', 'july', 'lip', 'lipiec'],
  ['aug', 'august', 'sie', 'sierpień'],
  ['sep', 'sept', 'september', 'wrz', 'wrzesień'],
  ['oct', 'october', 'paź', 'październik'],
  ['nov', 'november', 'lis', 'listopad'],
  ['dec', 'december', 'gru', 'grudzień'],
];
/** „sty”, „Jan.”, „sty 2026”, „Jan-26”. */
const NAMED_MONTH_RE = /^(\p{L}+)\.?(?:[\s\-/.']*(\d{4}|\d{2}))?$/u;
/** „01.2026”, „1/2026” albo „2026-01”. */
const NUMERIC_MONTH_RE = /^(?:(\d{1,2})[./-](\d{4})|(\d{4})[./-](\d{1,2}))$/;

interface Header {
  kind: BudgetKind;
  nameColumn: number;
  months: { column: number; month: IsoMonth }[];
  yearAssumed: boolean;
}

function isoMonth(year: number, month: number): IsoMonth | null {
  return month >= 1 && month <= 12
    ? `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`
    : null;
}

/** Miesiąc z komórki nagłówka; `hasYear: false`, gdy rok trzeba przyjąć z zewnątrz. */
export function parseHeaderMonth(
  cell: RawCell,
  assumedYear: number,
): { month: IsoMonth; hasYear: boolean } | null {
  // Liczba w nagłówku to kolumna sumy za rok (np. 2026), nie data.
  if (typeof cell !== 'string') {
    return null;
  }
  const text = cell.trim().toLocaleLowerCase('pl');
  const date = parseImportDate(text);
  if (date !== null) {
    return { month: monthOf(date), hasYear: true };
  }
  const numeric = NUMERIC_MONTH_RE.exec(text);
  if (numeric) {
    const month = isoMonth(Number(numeric[2] ?? numeric[3]), Number(numeric[1] ?? numeric[4]));
    return month === null ? null : { month, hasYear: true };
  }
  const named = NAMED_MONTH_RE.exec(text);
  const index = named ? MONTH_NAMES.findIndex((names) => names.includes(named[1]!)) : -1;
  if (!named || index === -1) {
    return null;
  }
  const yearText = named[2];
  const year =
    yearText === undefined ? assumedYear : Number(yearText) + (yearText.length === 2 ? 2000 : 0);
  return { month: isoMonth(year, index + 1)!, hasYear: yearText !== undefined };
}

function readHeader(
  row: readonly RawCell[],
  assumedYear: number,
  minMonths: number,
): Header | null {
  const nameColumn = row.findIndex((cell) => parseImportKind(cell) !== null);
  if (nameColumn === -1) {
    return null;
  }
  const months: Header['months'] = [];
  const seen = new Set<IsoMonth>();
  let yearAssumed = false;
  for (let column = nameColumn + 1; column < row.length; column += 1) {
    const parsed = parseHeaderMonth(row[column] ?? null, assumedYear);
    if (parsed && !seen.has(parsed.month)) {
      seen.add(parsed.month);
      months.push({ column, month: parsed.month });
      yearAssumed ||= !parsed.hasYear;
    }
  }
  return months.length >= minMonths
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
 * i miesiącami, a kończą wierszem sumy. Sam rodzaj bez kwot zaczyna sekcję z tymi samymi miesiącami.
 * `null`, gdy arkusz nie ma takiego układu.
 * Powtórzona nazwa w tej samej sekcji: kwoty się sumują.
 */
export function parsePlanSheet(
  sheet: RawSheet,
  assumedYear: number,
  minMonths = MIN_HEADER_MONTHS,
): PlanSheet | null {
  const categories = new Map<
    string,
    { kind: BudgetKind; name: string; amounts: Map<IsoMonth, number> }
  >();
  const issues: PlanImportIssue[] = [];
  const headerYears = new Set<number>();
  let yearAssumed = false;
  let found = false;
  let section: Header | null = null;
  let lastHeader: Header | null = null;

  sheet.rows.forEach((row, index) => {
    const header = readHeader(row, assumedYear, minMonths);
    if (header) {
      section = header;
      lastHeader = header;
      found = true;
      yearAssumed ||= header.yearAssumed;
      header.months.forEach(({ month }) => headerYears.add(Number(month.slice(0, 4))));
      return;
    }
    if (lastHeader) {
      const { nameColumn, months }: Header = lastHeader;
      const kind = parseImportKind(row[nameColumn] ?? null);
      if (kind !== null && months.every(({ column }) => readAmount(row[column] ?? null) === 0)) {
        section = { ...(lastHeader as Header), kind };
        return;
      }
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
