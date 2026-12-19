import type { AssetClass, Holding, Valuation } from '../capital/types';
import type { IsoDate } from '../shared/dates';
import type { AppSettings } from '../shared/settings';

export const BACKUP_FORMAT = 'capital-backup';
export const BACKUP_SCHEMA_VERSION = 1;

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
