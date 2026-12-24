import type { BudgetCategory, Transaction } from '../budget/types';
import { categoryKeyId, normalizeCategoryName, suggestCategoryResolutions } from './categories';
import { parseImportAmount, parseImportDate, parseImportKind } from './cells';
import type {
  CategoryResolution,
  ColumnMapping,
  ImportCategoryKey,
  ImportField,
  ImportRowIssue,
  ImportTransactionDraft,
  RawCell,
  RawSheet,
  TransactionImportReport,
} from './types';

const MAX_CATEGORY_NAME_LENGTH = 60;
const MAX_DETAILS_LENGTH = 500;
const FIELD_ORDER: readonly ImportField[] = ['date', 'kind', 'category', 'amount', 'details'];

export interface TransactionImportInput {
  sheet: RawSheet;
  mapping: ColumnMapping;
  resolutions: ReadonlyMap<string, CategoryResolution>;
  categories: readonly BudgetCategory[];
  transactions: readonly Transaction[];
  /** D24: kwoty ujemne brane bez znaku (arkusze z wydatkami na minusie). */
  absoluteAmounts?: boolean;
}

function normalizeCell(cell: RawCell | undefined): RawCell {
  if (cell === undefined) return null;
  if (typeof cell === 'string') {
    const trimmed = cell.trim();
    return trimmed === '' ? null : trimmed;
  }
  return cell;
}

function cellText(cell: RawCell): string | null {
  return cell === null ? null : String(cell);
}

function duplicateKey(
  date: string,
  kind: string,
  categoryId: string,
  amountMinor: number,
  details: string | undefined,
): string {
  return [date, kind, categoryId, amountMinor, details ?? ''].join('\u0000');
}

/** Raport dry-run importu transakcji (D22): bez efektów ubocznych, deterministyczny. */
export function buildTransactionImport(input: TransactionImportInput): TransactionImportReport {
  const { sheet, mapping, categories, transactions } = input;
  const fields = FIELD_ORDER.filter((field) => mapping.columns[field] !== undefined);

  const existing = new Set(
    transactions.map((t) => duplicateKey(t.date, t.kind, t.categoryId, t.amountMinor, t.details)),
  );

  const keyOrder = new Map<string, ImportCategoryKey>();
  const drafts: ImportTransactionDraft[] = [];
  const issues: ImportRowIssue[] = [];
  const counts = { dataRows: 0, valid: 0, invalid: 0, skipped: 0, empty: 0, duplicates: 0 };
  const usedNew = new Set<string>();

  const rowsWithKeys = sheet.rows.slice(mapping.headerRow + 1).map((cells, offset) => {
    const row = mapping.headerRow + offset + 2;
    const get = (field: ImportField): RawCell => {
      const col = mapping.columns[field];
      return col === undefined ? null : normalizeCell(cells[col]);
    };
    const values = Object.fromEntries(fields.map((f) => [f, get(f)])) as Record<
      ImportField,
      RawCell
    >;
    const kind = parseImportKind(values.kind ?? null);
    const rawName = cellText(values.category ?? null);
    const name = rawName === null ? '' : normalizeCategoryName(rawName);
    let key: ImportCategoryKey | undefined;
    if (kind !== null && name !== '' && name.length <= MAX_CATEGORY_NAME_LENGTH) {
      key = { kind, name };
      const id = categoryKeyId(key);
      if (!keyOrder.has(id)) keyOrder.set(id, key);
    }
    return { row, values, kind, name, key };
  });

  const categoryKeys = [...keyOrder.values()];
  const suggested = suggestCategoryResolutions(categoryKeys, categories);
  const resolve = (key: ImportCategoryKey): CategoryResolution => {
    const id = categoryKeyId(key);
    return input.resolutions.get(id) ?? suggested.get(id) ?? { action: 'create' };
  };

  for (const { row, values, kind, name, key } of rowsWithKeys) {
    if (fields.every((field) => values[field] === null)) {
      counts.empty++;
      continue;
    }
    counts.dataRows++;
    const resolution = key ? resolve(key) : undefined;
    if (resolution?.action === 'skip') {
      counts.skipped++;
      continue;
    }

    const rowIssues: ImportRowIssue[] = [];
    const issue = (field: ImportField, code: ImportRowIssue['code']) =>
      rowIssues.push({ row, field, code });

    const dateCell = values.date ?? null;
    const date = parseImportDate(dateCell);
    if (dateCell === null) issue('date', 'required');
    else if (date === null) issue('date', 'invalidDate');

    if ((values.kind ?? null) === null) issue('kind', 'required');
    else if (kind === null) issue('kind', 'invalidKind');

    if (name === '') issue('category', 'required');
    else if (name.length > MAX_CATEGORY_NAME_LENGTH) issue('category', 'tooLong');

    const amountCell = values.amount ?? null;
    const amount =
      amountCell === null
        ? null
        : parseImportAmount(amountCell, { absolute: input.absoluteAmounts === true });
    if (amount === null) issue('amount', 'required');
    else if (!amount.ok) issue('amount', amount.error);

    const detailsText = cellText(values.details ?? null)?.trim();
    const details = detailsText === undefined || detailsText === '' ? undefined : detailsText;
    if (details !== undefined && details.length > MAX_DETAILS_LENGTH) issue('details', 'tooLong');

    if (rowIssues.length > 0 || !key || !resolution || date === null || !amount?.ok) {
      counts.invalid++;
      issues.push(...rowIssues);
      continue;
    }

    const duplicateOfExisting =
      resolution.action === 'existing' &&
      existing.has(duplicateKey(date, key.kind, resolution.categoryId, amount.value, details));
    if (resolution.action === 'create') usedNew.add(categoryKeyId(key));

    const draft: ImportTransactionDraft = {
      row,
      date,
      kind: key.kind,
      categoryKey: key,
      amountMinor: amount.value,
      duplicateOfExisting,
    };
    if (details !== undefined) draft.details = details;
    drafts.push(draft);
    counts.valid++;
    if (duplicateOfExisting) counts.duplicates++;
  }

  issues.sort(
    (a, b) => a.row - b.row || FIELD_ORDER.indexOf(a.field) - FIELD_ORDER.indexOf(b.field),
  );

  return {
    drafts,
    issues,
    categoryKeys,
    newCategories: categoryKeys.filter((key) => usedNew.has(categoryKeyId(key))),
    counts,
  };
}
