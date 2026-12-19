import type { AssetClass, Holding, Valuation } from '../capital/types';
import { isIsoDate, type IsoDate } from '../shared/dates';
import { BASE_CURRENCY, isAmountMinor } from '../shared/money';
import { err, ok, type Result } from '../shared/result';
import type { AppSettings } from '../shared/settings';

export const BACKUP_FORMAT = 'capital-backup';
export const BACKUP_SCHEMA_VERSION = 1;

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const MAX_NAME_LENGTH = 60;
const MAX_NOTE_LENGTH = 500;

export interface BackupData {
  settings: AppSettings;
  assetClasses: AssetClass[];
  holdings: Holding[];
  valuations: Valuation[];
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
  | 'unsupportedCurrency';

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

function canonicalSettings(s: AppSettings): AppSettings {
  return {
    id: s.id,
    baseCurrency: s.baseCurrency,
    locale: s.locale,
    schemaVersion: s.schemaVersion,
  };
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
    },
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}

export function backupFileName(today: IsoDate): string {
  return `capital-backup-${today}.json`;
}

export function countBackup(data: BackupData): {
  assetClasses: number;
  holdings: number;
  valuations: number;
} {
  return {
    assetClasses: data.assetClasses.length,
    holdings: data.holdings.length,
    valuations: data.valuations.length,
  };
}

/**
 * Punkt rozszerzenia dla migracji kopii starszych schematów w pamięci (np. v1 → v2 w T12).
 * Dla v1 jest tożsamością.
 */
function migrateBackup(raw: UnknownRecord): UnknownRecord {
  return raw;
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

  if (!valid) {
    return undefined;
  }

  return {
    id: 'app',
    baseCurrency: baseCurrency!,
    locale: raw.locale as string,
    schemaVersion: BACKUP_SCHEMA_VERSION,
  };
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
    },
  });
}
