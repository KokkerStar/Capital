import {
  categoryKeyId,
  guessColumnMapping,
  normalizeCategoryName,
  parseImportKind,
  parsePlanSheet,
  suggestCategoryResolutions,
  type BudgetCategory,
  type BudgetKind,
  type BudgetPlanEntry,
  type IsoMonth,
  type ColumnMapping,
  type CategoryResolution,
  type ImportCategoryKey,
  type PlanImportCategory,
  type PlanImportIssue,
  type PlanSheet,
  type RawCell,
  type RawSheet,
  type RawWorkbook,
} from '../domain';
import { importTexts } from './texts';

export const MAX_HEADER_ROW = 20;

export interface ColumnOption {
  value: number;
  label: string;
}

export interface ResolutionOption {
  value: string;
  label: string;
  resolution: CategoryResolution;
}

/** Litera kolumny jak w Excelu: 0 → A, 26 → AA. */
export function columnLetter(index: number): string {
  let name = '';
  let n = index + 1;
  while (n > 0) {
    const rem = (n - 1) % 26;
    name = String.fromCharCode(65 + rem) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

function cellLabel(cell: RawCell | undefined): string {
  if (cell === null || cell === undefined) return '';
  return String(cell).trim();
}

/** Opcje kolumn: „A: Date”; pusta komórka nagłówka → sama litera. */
export function columnOptions(sheet: RawSheet, headerRow: number): ColumnOption[] {
  const width = sheet.rows.reduce((max, row) => Math.max(max, row.length), 0);
  const header = sheet.rows[headerRow] ?? [];
  return Array.from({ length: width }, (_, col) => {
    const text = cellLabel(header[col]);
    return { value: col, label: text === '' ? columnLetter(col) : `${columnLetter(col)}: ${text}` };
  });
}

/** Utwórz / pomiń / aktywne kategorie tego samego rodzaju (alfabetycznie). */
export function resolutionOptions(
  key: ImportCategoryKey,
  categories: readonly BudgetCategory[],
): ResolutionOption[] {
  const existing = categories
    .filter((c) => !c.archived && c.kind === key.kind)
    .sort((a, b) => a.name.localeCompare(b.name, 'pl'))
    .map<ResolutionOption>((c) => ({
      value: `existing:${c.id}`,
      label: c.name,
      resolution: { action: 'existing', categoryId: c.id },
    }));
  return [
    { value: 'create', label: importTexts.createOption, resolution: { action: 'create' } },
    { value: 'skip', label: importTexts.skipOption, resolution: { action: 'skip' } },
    ...existing,
  ];
}

export function resolutionValue(resolution: CategoryResolution): string {
  return resolution.action === 'existing' ? `existing:${resolution.categoryId}` : resolution.action;
}

/** Pierwszy arkusz z rozpoznanym nagłówkiem, inaczej pierwszy. */
export function defaultSheetIndex(workbook: RawWorkbook): number {
  const index = workbook.sheets.findIndex((sheet) => guessColumnMapping(sheet) !== null);
  return index === -1 ? 0 : index;
}

export interface PlanImportGroup {
  kind: BudgetKind;
  rows: PlanImportPreview['rows'];
  /** Sumy grupy w kolejności `months`, do porównania z arkuszem. */
  monthTotals: number[];
  totalMinor: number;
}

export function groupPlanPreview(
  rows: PlanImportPreview['rows'],
  months: readonly IsoMonth[],
): PlanImportGroup[] {
  return (['income', 'expense', 'savings'] as const)
    .map((kind) => {
      const own = rows.filter((row) => row.category.kind === kind);
      return {
        kind,
        rows: own,
        monthTotals: months.map((month) =>
          own.reduce((sum, row) => sum + (row.category.amounts.get(month) ?? 0), 0),
        ),
        totalMinor: own.reduce((sum, row) => sum + row.totalMinor, 0),
      };
    })
    .filter((group) => group.rows.length > 0);
}

/** Pierwszy arkusz z planem rocznym (T27) albo -1. */
export function planSheetIndex(workbook: RawWorkbook, year: number): number {
  return workbook.sheets.findIndex((sheet) => parsePlanSheet(sheet, year) !== null);
}

export interface PlanImportPreview {
  /** Kategorie do zapisu, z kwotami tylko z wybranego roku. */
  rows: { category: PlanImportCategory; totalMinor: number; isNew: boolean }[];
  entryCount: number;
  /** Kwoty w aplikacji, które dostaną inną wartość. */
  replaced: number;
  issues: PlanImportIssue[];
  hasChanges: boolean;
}

export function buildPlanImportPreview(
  plan: PlanSheet,
  year: number,
  categories: readonly BudgetCategory[],
  entries: readonly BudgetPlanEntry[],
  skipEmpty: boolean,
): PlanImportPreview {
  const inYear = (month: string): boolean => Number(month.slice(0, 4)) === year;
  const resolutions = suggestCategoryResolutions(plan.categories, categories);
  const current = new Map(
    entries.map((entry) => [`${entry.categoryId} ${entry.month}`, entry.amountMinor]),
  );
  let entryCount = 0;
  let replaced = 0;

  const rows = plan.categories.flatMap((source) => {
    const amounts = new Map([...source.amounts].filter(([month]) => inYear(month)));
    if (skipEmpty && amounts.size === 0) {
      return [];
    }
    const resolution = resolutions.get(categoryKeyId(source));
    let totalMinor = 0;
    for (const [month, amount] of amounts) {
      totalMinor += amount;
      if (resolution?.action === 'existing') {
        const previous = current.get(`${resolution.categoryId} ${month}`);
        replaced += previous !== undefined && previous !== amount ? 1 : 0;
      }
    }
    entryCount += amounts.size;
    return [
      { category: { ...source, amounts }, totalMinor, isNew: resolution?.action !== 'existing' },
    ];
  });

  return {
    rows,
    entryCount,
    replaced,
    issues: plan.issues.filter((issue) => issue.month === undefined || inYear(issue.month)),
    hasChanges: entryCount > 0 || rows.some((row) => row.isNew),
  };
}

/** Indeksy (od 0) wierszy, które mogą być nagłówkiem: pierwsze 20. */
export function headerRowOptions(sheet: RawSheet): number[] {
  const count = Math.max(1, Math.min(sheet.rows.length, MAX_HEADER_ROW));
  return Array.from({ length: count }, (_, i) => i);
}

/** Liczba wierszy pliku przypadających na każdy klucz kategorii (po wierszu nagłówka). */
export function categoryRowCounts(sheet: RawSheet, mapping: ColumnMapping): Map<string, number> {
  const counts = new Map<string, number>();
  const kindCol = mapping.columns.kind;
  const categoryCol = mapping.columns.category;
  if (kindCol === undefined || categoryCol === undefined) return counts;
  for (const row of sheet.rows.slice(mapping.headerRow + 1)) {
    const kind = parseImportKind(row[kindCol] ?? null);
    const rawName = row[categoryCol];
    if (kind === null || rawName === null || rawName === undefined) continue;
    const name = normalizeCategoryName(String(rawName));
    if (name === '') continue;
    const id = categoryKeyId({ kind, name });
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}
