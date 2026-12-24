import type {
  BudgetCategory,
  BudgetKind,
  BudgetPlanEntry,
  BudgetSettings,
  SavingsRateMode,
  Transaction,
} from '../budget/types';
import { validateBudgetSettings } from '../budget/validation';
import type { AssetClass, Holding, Valuation } from '../capital/types';
import type { ImportBatch } from '../import/types';
import { isIsoDate, type IsoDate } from '../shared/dates';
import { BASE_CURRENCY, isAmountMinor } from '../shared/money';
import { isIsoMonth, type IsoMonth } from '../shared/months';
import { err, ok, type Result } from '../shared/result';
import type { AppSettings } from '../shared/settings';

export const BACKUP_FORMAT = 'capital-backup';
export const BACKUP_SCHEMA_VERSION = 3;

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const MAX_NAME_LENGTH = 60;
const MAX_NOTE_LENGTH = 500;

export interface BackupData {
  settings: AppSettings;
  assetClasses: AssetClass[];
  holdings: Holding[];
  valuations: Valuation[];
  budgetCategories: BudgetCategory[];
  budgetPlanEntries: BudgetPlanEntry[];
  transactions: Transaction[];
  importBatches: ImportBatch[];
}

export interface BackupCounts {
  assetClasses: number;
  holdings: number;
  valuations: number;
  budgetCategories: number;
  budgetPlanEntries: number;
  transactions: number;
  importBatches: number;
}

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  schemaVersion: number;
  exportedAt: string;
  data: BackupData;
}

export type BackupIssueCode =
  | 'invalidJson'
  | 'notCapitalBackup'
  | 'newerSchema'
  | 'unsupportedSchema'
  | 'invalidField'
  | 'duplicateId'
  | 'missingReference'
  | 'unsupportedCurrency'
  | 'duplicatePlanEntry';

export interface BackupIssue {
  path: string;
  code: BackupIssueCode;
}

type UnknownRecord = Record<string, unknown>;

function isPlainObject(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function compareById(a: { id: string }, b: { id: string }): number {
  if (a.id < b.id) {
    return -1;
  }
  if (a.id > b.id) {
    return 1;
  }
  return 0;
}

function canonicalBudgetSettings(b: BudgetSettings): BudgetSettings {
  return {
    budgetStartYear: b.budgetStartYear,
    lateIncomeShift: { enabled: b.lateIncomeShift.enabled, fromDay: b.lateIncomeShift.fromDay },
    savingsRateMode: b.savingsRateMode,
  };
}

function canonicalSettings(s: AppSettings): AppSettings {
  const out: AppSettings = {
    id: s.id,
    baseCurrency: s.baseCurrency,
    locale: s.locale,
    schemaVersion: s.schemaVersion,
  };
  if (s.budget !== undefined) {
    out.budget = canonicalBudgetSettings(s.budget);
  }
  return out;
}

function canonicalAssetClass(c: AssetClass): AssetClass {
  const out: AssetClass = {
    id: c.id,
    name: c.name,
    color: c.color,
    order: c.order,
    archived: c.archived,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
  if (c.importBatchId !== undefined) {
    out.importBatchId = c.importBatchId;
  }
  return out;
}

function canonicalHolding(h: Holding): Holding {
  const out: Holding = {
    id: h.id,
    assetClassId: h.assetClassId,
    name: h.name,
    currency: h.currency,
    order: h.order,
    archived: h.archived,
    createdAt: h.createdAt,
    updatedAt: h.updatedAt,
  };
  if (h.note !== undefined) {
    out.note = h.note;
  }
  if (h.importBatchId !== undefined) {
    out.importBatchId = h.importBatchId;
  }
  return out;
}

function canonicalValuation(v: Valuation): Valuation {
  const out: Valuation = {
    id: v.id,
    holdingId: v.holdingId,
    date: v.date,
    amountMinor: v.amountMinor,
    currency: v.currency,
    createdAt: v.createdAt,
    updatedAt: v.updatedAt,
  };
  if (v.importBatchId !== undefined) {
    out.importBatchId = v.importBatchId;
  }
  return out;
}

function canonicalBudgetCategory(c: BudgetCategory): BudgetCategory {
  const out: BudgetCategory = {
    id: c.id,
    kind: c.kind,
    name: c.name,
    order: c.order,
    archived: c.archived,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
  if (c.linkedAssetClassId !== undefined) {
    out.linkedAssetClassId = c.linkedAssetClassId;
  }
  if (c.linkedHoldingId !== undefined) {
    out.linkedHoldingId = c.linkedHoldingId;
  }
  if (c.importBatchId !== undefined) {
    out.importBatchId = c.importBatchId;
  }
  return out;
}

function canonicalPlanEntry(e: BudgetPlanEntry): BudgetPlanEntry {
  const out: BudgetPlanEntry = {
    id: e.id,
    categoryId: e.categoryId,
    month: e.month,
    amountMinor: e.amountMinor,
    currency: e.currency,
    createdAt: e.createdAt,
    updatedAt: e.updatedAt,
  };
  if (e.importBatchId !== undefined) {
    out.importBatchId = e.importBatchId;
  }
  return out;
}

function canonicalTransaction(t: Transaction): Transaction {
  const out: Transaction = {
    id: t.id,
    date: t.date,
    kind: t.kind,
    categoryId: t.categoryId,
    amountMinor: t.amountMinor,
    currency: t.currency,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
  };
  if (t.details !== undefined) {
    out.details = t.details;
  }
  if (t.importBatchId !== undefined) {
    out.importBatchId = t.importBatchId;
  }
  return out;
}

function canonicalImportBatch(b: ImportBatch): ImportBatch {
  return {
    id: b.id,
    source: b.source,
    fileName: b.fileName,
    importedAt: b.importedAt,
    counts: { transactions: b.counts.transactions, categories: b.counts.categories },
    backupRef: b.backupRef,
    createdAt: b.createdAt,
    updatedAt: b.updatedAt,
  };
}

export function serializeBackup(data: BackupData, exportedAt: string): string {
  const file: BackupFile = {
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt,
    data: {
      settings: canonicalSettings(data.settings),
      assetClasses: [...data.assetClasses].sort(compareById).map(canonicalAssetClass),
      holdings: [...data.holdings].sort(compareById).map(canonicalHolding),
      valuations: [...data.valuations].sort(compareById).map(canonicalValuation),
      budgetCategories: [...data.budgetCategories].sort(compareById).map(canonicalBudgetCategory),
      budgetPlanEntries: [...data.budgetPlanEntries].sort(compareById).map(canonicalPlanEntry),
      transactions: [...data.transactions].sort(compareById).map(canonicalTransaction),
      importBatches: [...data.importBatches].sort(compareById).map(canonicalImportBatch),
    },
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}

export function backupFileName(today: IsoDate): string {
  return `capital-backup-${today}.json`;
}

export function countBackup(data: BackupData): BackupCounts {
  return {
    assetClasses: data.assetClasses.length,
    holdings: data.holdings.length,
    valuations: data.valuations.length,
    budgetCategories: data.budgetCategories.length,
    budgetPlanEntries: data.budgetPlanEntries.length,
    transactions: data.transactions.length,
    importBatches: data.importBatches.length,
  };
}

/**
 * Migracja kopii starszych schematów w pamięci (PLAN.md §6).
 * v1 → v2: kopia v1 nie ma budżetu, więc dostaje puste tablice budżetu.
 * v2 → v3: kopia v2 nie ma paczek importu, więc dostaje pustą listę (D23).
 */
function migrateBackup(raw: UnknownRecord): UnknownRecord {
  let data = raw.data as UnknownRecord;
  if (raw.schemaVersion === 1) {
    data = { ...data, budgetCategories: [], budgetPlanEntries: [], transactions: [] };
  }
  if (raw.schemaVersion === 1 || raw.schemaVersion === 2) {
    data = { ...data, importBatches: [] };
  }
  return { ...raw, data };
}

function isBudgetKind(value: unknown): value is BudgetKind {
  return value === 'income' || value === 'expense' || value === 'savings';
}

function isSavingsRateMode(value: unknown): value is SavingsRateMode {
  return value === 'allocated' || value === 'notSpent';
}

function checkCurrency(value: unknown, path: string, issues: BackupIssue[]): string | undefined {
  if (typeof value !== 'string') {
    issues.push({ path, code: 'invalidField' });
    return undefined;
  }
  if (value !== BASE_CURRENCY) {
    issues.push({ path, code: 'unsupportedCurrency' });
    return undefined;
  }
  return value;
}

function checkRecordMeta(
  raw: UnknownRecord,
  basePath: string,
  seenIds: Set<string>,
  issues: BackupIssue[],
): { id: string; createdAt: string; updatedAt: string; importBatchId?: string } | undefined {
  let valid = true;

  const id = raw.id;
  if (!isNonEmptyString(id)) {
    issues.push({ path: `${basePath}.id`, code: 'invalidField' });
    valid = false;
  } else if (seenIds.has(id)) {
    issues.push({ path: `${basePath}.id`, code: 'duplicateId' });
    valid = false;
  } else {
    seenIds.add(id);
  }

  const createdAt = raw.createdAt;
  if (!isNonEmptyString(createdAt)) {
    issues.push({ path: `${basePath}.createdAt`, code: 'invalidField' });
    valid = false;
  }

  const updatedAt = raw.updatedAt;
  if (!isNonEmptyString(updatedAt)) {
    issues.push({ path: `${basePath}.updatedAt`, code: 'invalidField' });
    valid = false;
  }

  let importBatchId: string | undefined;
  if (raw.importBatchId !== undefined) {
    if (typeof raw.importBatchId !== 'string') {
      issues.push({ path: `${basePath}.importBatchId`, code: 'invalidField' });
      valid = false;
    } else {
      importBatchId = raw.importBatchId;
    }
  }

  if (!valid) {
    return undefined;
  }

  const meta: { id: string; createdAt: string; updatedAt: string; importBatchId?: string } = {
    id: id as string,
    createdAt: createdAt as string,
    updatedAt: updatedAt as string,
  };
  if (importBatchId !== undefined) {
    meta.importBatchId = importBatchId;
  }
  return meta;
}

function validateSettingsRecord(raw: unknown, issues: BackupIssue[]): AppSettings | undefined {
  if (!isPlainObject(raw)) {
    issues.push({ path: 'data.settings', code: 'invalidField' });
    return undefined;
  }

  let valid = true;

  if (raw.id !== 'app') {
    issues.push({ path: 'data.settings.id', code: 'invalidField' });
    valid = false;
  }

  const baseCurrency = checkCurrency(raw.baseCurrency, 'data.settings.baseCurrency', issues);
  if (baseCurrency === undefined) {
    valid = false;
  }

  if (!isNonEmptyString(raw.locale)) {
    issues.push({ path: 'data.settings.locale', code: 'invalidField' });
    valid = false;
  }

  let budget: BudgetSettings | undefined;
  if (raw.budget !== undefined) {
    budget = validateBudgetSettingsRecord(raw.budget, issues);
    if (budget === undefined) {
      valid = false;
    }
  }

  if (!valid) {
    return undefined;
  }

  const settings: AppSettings = {
    id: 'app',
    baseCurrency: baseCurrency!,
    locale: raw.locale as string,
    schemaVersion: BACKUP_SCHEMA_VERSION,
  };
  if (budget !== undefined) {
    settings.budget = budget;
  }
  return settings;
}

const BUDGET_SETTINGS_FIELD_PATHS: Record<string, string> = {
  budgetStartYear: 'data.settings.budget.budgetStartYear',
  fromDay: 'data.settings.budget.lateIncomeShift.fromDay',
  savingsRateMode: 'data.settings.budget.savingsRateMode',
};

function validateBudgetSettingsRecord(
  raw: unknown,
  issues: BackupIssue[],
): BudgetSettings | undefined {
  const basePath = 'data.settings.budget';
  if (!isPlainObject(raw)) {
    issues.push({ path: basePath, code: 'invalidField' });
    return undefined;
  }

  let valid = true;
  if (typeof raw.budgetStartYear !== 'number') {
    issues.push({ path: `${basePath}.budgetStartYear`, code: 'invalidField' });
    valid = false;
  }
  if (!isSavingsRateMode(raw.savingsRateMode)) {
    issues.push({ path: `${basePath}.savingsRateMode`, code: 'invalidField' });
    valid = false;
  }
  const shift = raw.lateIncomeShift;
  if (!isPlainObject(shift)) {
    issues.push({ path: `${basePath}.lateIncomeShift`, code: 'invalidField' });
    valid = false;
  } else {
    if (typeof shift.enabled !== 'boolean') {
      issues.push({ path: `${basePath}.lateIncomeShift.enabled`, code: 'invalidField' });
      valid = false;
    }
    if (typeof shift.fromDay !== 'number') {
      issues.push({ path: `${basePath}.lateIncomeShift.fromDay`, code: 'invalidField' });
      valid = false;
    }
  }
  if (!valid) {
    return undefined;
  }

  const lateIncomeShift = shift as UnknownRecord;
  const result = validateBudgetSettings({
    budgetStartYear: raw.budgetStartYear as number,
    lateIncomeShift: {
      enabled: lateIncomeShift.enabled as boolean,
      fromDay: lateIncomeShift.fromDay as number,
    },
    savingsRateMode: raw.savingsRateMode as SavingsRateMode,
  });
  if (!result.ok) {
    for (const issue of result.error) {
      issues.push({
        path: BUDGET_SETTINGS_FIELD_PATHS[issue.field] ?? basePath,
        code: 'invalidField',
      });
    }
    return undefined;
  }
  return result.value;
}

function validateAssetClassRecord(
  raw: unknown,
  index: number,
  seenIds: Set<string>,
  issues: BackupIssue[],
): AssetClass | undefined {
  const basePath = `data.assetClasses[${index}]`;
  if (!isPlainObject(raw)) {
    issues.push({ path: basePath, code: 'invalidField' });
    return undefined;
  }

  const meta = checkRecordMeta(raw, basePath, seenIds, issues);
  let valid = meta !== undefined;

  if (
    typeof raw.name !== 'string' ||
    raw.name.trim().length === 0 ||
    raw.name.trim().length > MAX_NAME_LENGTH
  ) {
    issues.push({ path: `${basePath}.name`, code: 'invalidField' });
    valid = false;
  }

  if (typeof raw.color !== 'string' || !HEX_COLOR_RE.test(raw.color)) {
    issues.push({ path: `${basePath}.color`, code: 'invalidField' });
    valid = false;
  }

  if (!isNonNegativeInt(raw.order)) {
    issues.push({ path: `${basePath}.order`, code: 'invalidField' });
    valid = false;
  }

  if (typeof raw.archived !== 'boolean') {
    issues.push({ path: `${basePath}.archived`, code: 'invalidField' });
    valid = false;
  }

  if (!valid || !meta) {
    return undefined;
  }

  const record: AssetClass = {
    id: meta.id,
    name: raw.name as string,
    color: raw.color as string,
    order: raw.order as number,
    archived: raw.archived as boolean,
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
  };
  if (meta.importBatchId !== undefined) {
    record.importBatchId = meta.importBatchId;
  }
  return record;
}

function validateHoldingRecord(
  raw: unknown,
  index: number,
  seenIds: Set<string>,
  assetClassIds: Set<string> | null,
  issues: BackupIssue[],
): Holding | undefined {
  const basePath = `data.holdings[${index}]`;
  if (!isPlainObject(raw)) {
    issues.push({ path: basePath, code: 'invalidField' });
    return undefined;
  }

  const meta = checkRecordMeta(raw, basePath, seenIds, issues);
  let valid = meta !== undefined;

  if (!isNonEmptyString(raw.assetClassId)) {
    issues.push({ path: `${basePath}.assetClassId`, code: 'invalidField' });
    valid = false;
  } else if (assetClassIds !== null && !assetClassIds.has(raw.assetClassId)) {
    issues.push({ path: `${basePath}.assetClassId`, code: 'missingReference' });
    valid = false;
  }

  if (
    typeof raw.name !== 'string' ||
    raw.name.trim().length === 0 ||
    raw.name.trim().length > MAX_NAME_LENGTH
  ) {
    issues.push({ path: `${basePath}.name`, code: 'invalidField' });
    valid = false;
  }

  const currency = checkCurrency(raw.currency, `${basePath}.currency`, issues);
  if (currency === undefined) {
    valid = false;
  }

  let note: string | undefined;
  if (raw.note !== undefined) {
    if (typeof raw.note !== 'string' || raw.note.length > MAX_NOTE_LENGTH) {
      issues.push({ path: `${basePath}.note`, code: 'invalidField' });
      valid = false;
    } else {
      note = raw.note;
    }
  }

  if (!isNonNegativeInt(raw.order)) {
    issues.push({ path: `${basePath}.order`, code: 'invalidField' });
    valid = false;
  }

  if (typeof raw.archived !== 'boolean') {
    issues.push({ path: `${basePath}.archived`, code: 'invalidField' });
    valid = false;
  }

  if (!valid || !meta) {
    return undefined;
  }

  const record: Holding = {
    id: meta.id,
    assetClassId: raw.assetClassId as string,
    name: raw.name as string,
    currency: currency!,
    order: raw.order as number,
    archived: raw.archived as boolean,
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
  };
  if (note !== undefined) {
    record.note = note;
  }
  if (meta.importBatchId !== undefined) {
    record.importBatchId = meta.importBatchId;
  }
  return record;
}

function validateValuationRecord(
  raw: unknown,
  index: number,
  seenIds: Set<string>,
  holdingIds: Set<string> | null,
  issues: BackupIssue[],
): Valuation | undefined {
  const basePath = `data.valuations[${index}]`;
  if (!isPlainObject(raw)) {
    issues.push({ path: basePath, code: 'invalidField' });
    return undefined;
  }

  const meta = checkRecordMeta(raw, basePath, seenIds, issues);
  let valid = meta !== undefined;

  if (!isNonEmptyString(raw.holdingId)) {
    issues.push({ path: `${basePath}.holdingId`, code: 'invalidField' });
    valid = false;
  } else if (holdingIds !== null && !holdingIds.has(raw.holdingId)) {
    issues.push({ path: `${basePath}.holdingId`, code: 'missingReference' });
    valid = false;
  }

  if (typeof raw.date !== 'string' || !isIsoDate(raw.date)) {
    issues.push({ path: `${basePath}.date`, code: 'invalidField' });
    valid = false;
  }

  if (typeof raw.amountMinor !== 'number' || !isAmountMinor(raw.amountMinor)) {
    issues.push({ path: `${basePath}.amountMinor`, code: 'invalidField' });
    valid = false;
  }

  const currency = checkCurrency(raw.currency, `${basePath}.currency`, issues);
  if (currency === undefined) {
    valid = false;
  }

  if (!valid || !meta) {
    return undefined;
  }

  const record: Valuation = {
    id: meta.id,
    holdingId: raw.holdingId as string,
    date: raw.date as IsoDate,
    amountMinor: raw.amountMinor as number,
    currency: currency!,
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
  };
  if (meta.importBatchId !== undefined) {
    record.importBatchId = meta.importBatchId;
  }
  return record;
}

function checkName(raw: UnknownRecord, basePath: string, issues: BackupIssue[]): boolean {
  if (
    typeof raw.name !== 'string' ||
    raw.name.trim().length === 0 ||
    raw.name.trim().length > MAX_NAME_LENGTH
  ) {
    issues.push({ path: `${basePath}.name`, code: 'invalidField' });
    return false;
  }
  return true;
}

function checkOptionalString(
  raw: UnknownRecord,
  field: string,
  basePath: string,
  issues: BackupIssue[],
): boolean {
  if (raw[field] !== undefined && typeof raw[field] !== 'string') {
    issues.push({ path: `${basePath}.${field}`, code: 'invalidField' });
    return false;
  }
  return true;
}

function validateBudgetCategoryRecord(
  raw: unknown,
  index: number,
  seenIds: Set<string>,
  issues: BackupIssue[],
): BudgetCategory | undefined {
  const basePath = `data.budgetCategories[${index}]`;
  if (!isPlainObject(raw)) {
    issues.push({ path: basePath, code: 'invalidField' });
    return undefined;
  }

  const meta = checkRecordMeta(raw, basePath, seenIds, issues);
  let valid = meta !== undefined;

  if (!isBudgetKind(raw.kind)) {
    issues.push({ path: `${basePath}.kind`, code: 'invalidField' });
    valid = false;
  }
  if (!checkName(raw, basePath, issues)) {
    valid = false;
  }
  if (!isNonNegativeInt(raw.order)) {
    issues.push({ path: `${basePath}.order`, code: 'invalidField' });
    valid = false;
  }
  if (typeof raw.archived !== 'boolean') {
    issues.push({ path: `${basePath}.archived`, code: 'invalidField' });
    valid = false;
  }
  if (!checkOptionalString(raw, 'linkedAssetClassId', basePath, issues)) {
    valid = false;
  }
  if (!checkOptionalString(raw, 'linkedHoldingId', basePath, issues)) {
    valid = false;
  }

  if (!valid || !meta) {
    return undefined;
  }

  const record: BudgetCategory = {
    id: meta.id,
    kind: raw.kind as BudgetKind,
    name: raw.name as string,
    order: raw.order as number,
    archived: raw.archived as boolean,
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
  };
  if (raw.linkedAssetClassId !== undefined) {
    record.linkedAssetClassId = raw.linkedAssetClassId as string;
  }
  if (raw.linkedHoldingId !== undefined) {
    record.linkedHoldingId = raw.linkedHoldingId as string;
  }
  if (meta.importBatchId !== undefined) {
    record.importBatchId = meta.importBatchId;
  }
  return record;
}

function checkCategoryReference(
  raw: UnknownRecord,
  basePath: string,
  categoryKinds: Map<string, BudgetKind> | null,
  issues: BackupIssue[],
): boolean {
  if (!isNonEmptyString(raw.categoryId)) {
    issues.push({ path: `${basePath}.categoryId`, code: 'invalidField' });
    return false;
  }
  if (categoryKinds !== null && !categoryKinds.has(raw.categoryId)) {
    issues.push({ path: `${basePath}.categoryId`, code: 'missingReference' });
    return false;
  }
  return true;
}

function validatePlanEntryRecord(
  raw: unknown,
  index: number,
  seenIds: Set<string>,
  seenPairs: Set<string>,
  categoryKinds: Map<string, BudgetKind> | null,
  issues: BackupIssue[],
): BudgetPlanEntry | undefined {
  const basePath = `data.budgetPlanEntries[${index}]`;
  if (!isPlainObject(raw)) {
    issues.push({ path: basePath, code: 'invalidField' });
    return undefined;
  }

  const meta = checkRecordMeta(raw, basePath, seenIds, issues);
  let valid = meta !== undefined;

  const hasCategory = checkCategoryReference(raw, basePath, categoryKinds, issues);
  if (!hasCategory) {
    valid = false;
  }

  const validMonth = typeof raw.month === 'string' && isIsoMonth(raw.month);
  if (!validMonth) {
    issues.push({ path: `${basePath}.month`, code: 'invalidField' });
    valid = false;
  }

  if (
    typeof raw.amountMinor !== 'number' ||
    !isAmountMinor(raw.amountMinor) ||
    raw.amountMinor < 0
  ) {
    issues.push({ path: `${basePath}.amountMinor`, code: 'invalidField' });
    valid = false;
  }

  const currency = checkCurrency(raw.currency, `${basePath}.currency`, issues);
  if (currency === undefined) {
    valid = false;
  }

  if (hasCategory && validMonth) {
    const pair = `${raw.categoryId as string}|${raw.month as string}`;
    if (seenPairs.has(pair)) {
      issues.push({ path: basePath, code: 'duplicatePlanEntry' });
      valid = false;
    } else {
      seenPairs.add(pair);
    }
  }

  if (!valid || !meta) {
    return undefined;
  }

  const record: BudgetPlanEntry = {
    id: meta.id,
    categoryId: raw.categoryId as string,
    month: raw.month as IsoMonth,
    amountMinor: raw.amountMinor as number,
    currency: currency!,
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
  };
  if (meta.importBatchId !== undefined) {
    record.importBatchId = meta.importBatchId;
  }
  return record;
}

function validateTransactionRecord(
  raw: unknown,
  index: number,
  seenIds: Set<string>,
  categoryKinds: Map<string, BudgetKind> | null,
  issues: BackupIssue[],
): Transaction | undefined {
  const basePath = `data.transactions[${index}]`;
  if (!isPlainObject(raw)) {
    issues.push({ path: basePath, code: 'invalidField' });
    return undefined;
  }

  const meta = checkRecordMeta(raw, basePath, seenIds, issues);
  let valid = meta !== undefined;

  if (typeof raw.date !== 'string' || !isIsoDate(raw.date)) {
    issues.push({ path: `${basePath}.date`, code: 'invalidField' });
    valid = false;
  }

  const hasCategory = checkCategoryReference(raw, basePath, categoryKinds, issues);
  if (!hasCategory) {
    valid = false;
  }

  if (!isBudgetKind(raw.kind)) {
    issues.push({ path: `${basePath}.kind`, code: 'invalidField' });
    valid = false;
  } else if (
    hasCategory &&
    categoryKinds !== null &&
    categoryKinds.get(raw.categoryId as string) !== raw.kind
  ) {
    issues.push({ path: `${basePath}.kind`, code: 'invalidField' });
    valid = false;
  }

  if (
    typeof raw.amountMinor !== 'number' ||
    !isAmountMinor(raw.amountMinor) ||
    raw.amountMinor <= 0
  ) {
    issues.push({ path: `${basePath}.amountMinor`, code: 'invalidField' });
    valid = false;
  }

  const currency = checkCurrency(raw.currency, `${basePath}.currency`, issues);
  if (currency === undefined) {
    valid = false;
  }

  if (
    raw.details !== undefined &&
    (typeof raw.details !== 'string' || raw.details.length > MAX_NOTE_LENGTH)
  ) {
    issues.push({ path: `${basePath}.details`, code: 'invalidField' });
    valid = false;
  }

  if (!valid || !meta) {
    return undefined;
  }

  const record: Transaction = {
    id: meta.id,
    date: raw.date as IsoDate,
    kind: raw.kind as BudgetKind,
    categoryId: raw.categoryId as string,
    amountMinor: raw.amountMinor as number,
    currency: currency!,
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
  };
  if (raw.details !== undefined) {
    record.details = raw.details as string;
  }
  if (meta.importBatchId !== undefined) {
    record.importBatchId = meta.importBatchId;
  }
  return record;
}

function validateImportBatchRecord(
  raw: unknown,
  index: number,
  seenIds: Set<string>,
  issues: BackupIssue[],
): ImportBatch | undefined {
  const basePath = `data.importBatches[${index}]`;
  if (!isPlainObject(raw)) {
    issues.push({ path: basePath, code: 'invalidField' });
    return undefined;
  }
  const meta = checkRecordMeta(raw, basePath, seenIds, issues);
  let valid = meta !== undefined;

  if (raw.source !== 'xlsx' && raw.source !== 'csv') {
    issues.push({ path: `${basePath}.source`, code: 'invalidField' });
    valid = false;
  }
  for (const field of ['fileName', 'importedAt', 'backupRef'] as const) {
    if (!isNonEmptyString(raw[field])) {
      issues.push({ path: `${basePath}.${field}`, code: 'invalidField' });
      valid = false;
    }
  }
  const counts = raw.counts;
  if (
    !isPlainObject(counts) ||
    !isNonNegativeInt(counts.transactions) ||
    !isNonNegativeInt(counts.categories)
  ) {
    issues.push({ path: `${basePath}.counts`, code: 'invalidField' });
    valid = false;
  }

  if (!valid || !meta) {
    return undefined;
  }
  const c = counts as { transactions: number; categories: number };
  return {
    id: meta.id,
    source: raw.source as ImportBatch['source'],
    fileName: raw.fileName as string,
    importedAt: raw.importedAt as string,
    counts: { transactions: c.transactions, categories: c.categories },
    backupRef: raw.backupRef as string,
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
  };
}

export function parseBackup(text: string): Result<BackupFile, BackupIssue[]> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return err([{ path: '', code: 'invalidJson' }]);
  }

  if (!isPlainObject(parsed) || parsed.format !== BACKUP_FORMAT || !isPlainObject(parsed.data)) {
    return err([{ path: '', code: 'notCapitalBackup' }]);
  }

  const schemaVersion = parsed.schemaVersion;
  if (typeof schemaVersion !== 'number' || !Number.isInteger(schemaVersion) || schemaVersion < 1) {
    return err([{ path: '', code: 'unsupportedSchema' }]);
  }
  if (schemaVersion > BACKUP_SCHEMA_VERSION) {
    return err([{ path: '', code: 'newerSchema' }]);
  }

  const migrated = migrateBackup(parsed);
  const rawData = migrated.data as UnknownRecord;
  const issues: BackupIssue[] = [];

  const exportedAt = migrated.exportedAt;
  if (!isNonEmptyString(exportedAt)) {
    issues.push({ path: 'exportedAt', code: 'invalidField' });
  }

  const settings = validateSettingsRecord(rawData.settings, issues);

  const assetClasses: AssetClass[] = [];
  let assetClassIds: Set<string> | null = null;
  if (!Array.isArray(rawData.assetClasses)) {
    issues.push({ path: 'data.assetClasses', code: 'invalidField' });
  } else {
    assetClassIds = new Set<string>();
    for (let i = 0; i < rawData.assetClasses.length; i += 1) {
      const record = validateAssetClassRecord(rawData.assetClasses[i], i, assetClassIds, issues);
      if (record) {
        assetClasses.push(record);
      }
    }
  }

  const holdings: Holding[] = [];
  let holdingIds: Set<string> | null = null;
  if (!Array.isArray(rawData.holdings)) {
    issues.push({ path: 'data.holdings', code: 'invalidField' });
  } else {
    holdingIds = new Set<string>();
    for (let i = 0; i < rawData.holdings.length; i += 1) {
      const record = validateHoldingRecord(
        rawData.holdings[i],
        i,
        holdingIds,
        assetClassIds,
        issues,
      );
      if (record) {
        holdings.push(record);
      }
    }
  }

  const valuations: Valuation[] = [];
  if (!Array.isArray(rawData.valuations)) {
    issues.push({ path: 'data.valuations', code: 'invalidField' });
  } else {
    const valuationIds = new Set<string>();
    for (let i = 0; i < rawData.valuations.length; i += 1) {
      const record = validateValuationRecord(
        rawData.valuations[i],
        i,
        valuationIds,
        holdingIds,
        issues,
      );
      if (record) {
        valuations.push(record);
      }
    }
  }

  const budgetCategories: BudgetCategory[] = [];
  let categoryKinds: Map<string, BudgetKind> | null = null;
  if (!Array.isArray(rawData.budgetCategories)) {
    issues.push({ path: 'data.budgetCategories', code: 'invalidField' });
  } else {
    const categoryIds = new Set<string>();
    categoryKinds = new Map<string, BudgetKind>();
    for (let i = 0; i < rawData.budgetCategories.length; i += 1) {
      const record = validateBudgetCategoryRecord(
        rawData.budgetCategories[i],
        i,
        categoryIds,
        issues,
      );
      if (record) {
        budgetCategories.push(record);
        categoryKinds.set(record.id, record.kind);
      }
    }
  }

  const budgetPlanEntries: BudgetPlanEntry[] = [];
  if (!Array.isArray(rawData.budgetPlanEntries)) {
    issues.push({ path: 'data.budgetPlanEntries', code: 'invalidField' });
  } else {
    const entryIds = new Set<string>();
    const pairs = new Set<string>();
    for (let i = 0; i < rawData.budgetPlanEntries.length; i += 1) {
      const record = validatePlanEntryRecord(
        rawData.budgetPlanEntries[i],
        i,
        entryIds,
        pairs,
        categoryKinds,
        issues,
      );
      if (record) {
        budgetPlanEntries.push(record);
      }
    }
  }

  const transactions: Transaction[] = [];
  if (!Array.isArray(rawData.transactions)) {
    issues.push({ path: 'data.transactions', code: 'invalidField' });
  } else {
    const transactionIds = new Set<string>();
    for (let i = 0; i < rawData.transactions.length; i += 1) {
      const record = validateTransactionRecord(
        rawData.transactions[i],
        i,
        transactionIds,
        categoryKinds,
        issues,
      );
      if (record) {
        transactions.push(record);
      }
    }
  }

  const importBatches: ImportBatch[] = [];
  if (!Array.isArray(rawData.importBatches)) {
    issues.push({ path: 'data.importBatches', code: 'invalidField' });
  } else {
    const batchIds = new Set<string>();
    for (let i = 0; i < rawData.importBatches.length; i += 1) {
      const record = validateImportBatchRecord(rawData.importBatches[i], i, batchIds, issues);
      if (record) {
        importBatches.push(record);
      }
    }
  }

  if (issues.length > 0 || !settings) {
    return err(issues);
  }

  return ok({
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: exportedAt as string,
    data: {
      settings,
      assetClasses,
      holdings,
      valuations,
      budgetCategories,
      budgetPlanEntries,
      transactions,
      importBatches,
    },
  });
}
