import {
  compareIsoDate,
  DEFAULT_LOCALE,
  type AppSettings,
  type AssetClass,
  type Holding,
  type Valuation,
} from '../domain';
import type { CapitalDatabase } from './db';

function assertNonEmptyId(record: { id: unknown }): void {
  if (typeof record.id !== 'string' || record.id.trim().length === 0) {
    throw new TypeError('Record id must be a non-empty string');
  }
}

function compareByOrderThenName(
  a: { order: number; name: string },
  b: { order: number; name: string },
): number {
  if (a.order !== b.order) {
    return a.order - b.order;
  }
  return a.name.localeCompare(b.name, DEFAULT_LOCALE);
}

function compareValuations(a: Valuation, b: Valuation): number {
  const dateCmp = compareIsoDate(a.date, b.date);
  if (dateCmp !== 0) {
    return dateCmp;
  }
  if (a.createdAt < b.createdAt) {
    return -1;
  }
  if (a.createdAt > b.createdAt) {
    return 1;
  }
  return 0;
}

export async function getSettings(db: CapitalDatabase): Promise<AppSettings | undefined> {
  return db.get('settings', 'app');
}

export async function putSettings(db: CapitalDatabase, settings: AppSettings): Promise<void> {
  assertNonEmptyId(settings);
  await db.put('settings', settings);
}

export async function listAssetClasses(
  db: CapitalDatabase,
  opts?: { includeArchived?: boolean },
): Promise<AssetClass[]> {
  const all = await db.getAllFromIndex('assetClasses', 'by-order');
  const filtered = opts?.includeArchived ? all : all.filter((item) => !item.archived);
  return filtered.sort(compareByOrderThenName);
}

export async function getAssetClass(
  db: CapitalDatabase,
  id: string,
): Promise<AssetClass | undefined> {
  return db.get('assetClasses', id);
}

export async function putAssetClass(db: CapitalDatabase, record: AssetClass): Promise<void> {
  assertNonEmptyId(record);
  await db.put('assetClasses', record);
}

export async function listHoldings(
  db: CapitalDatabase,
  opts?: { assetClassId?: string; includeArchived?: boolean },
): Promise<Holding[]> {
  const records =
    opts?.assetClassId !== undefined
      ? await db.getAllFromIndex('holdings', 'by-assetClass', opts.assetClassId)
      : await db.getAll('holdings');
  const filtered = opts?.includeArchived ? records : records.filter((item) => !item.archived);
  return filtered.sort(compareByOrderThenName);
}

export async function getHolding(db: CapitalDatabase, id: string): Promise<Holding | undefined> {
  return db.get('holdings', id);
}

export async function putHolding(db: CapitalDatabase, record: Holding): Promise<void> {
  assertNonEmptyId(record);
  await db.put('holdings', record);
}

export async function listValuations(
  db: CapitalDatabase,
  opts?: { holdingId?: string },
): Promise<Valuation[]> {
  const records =
    opts?.holdingId !== undefined
      ? await db.getAllFromIndex(
          'valuations',
          'by-holding-date',
          IDBKeyRange.bound([opts.holdingId, ''], [opts.holdingId, '\uffff']),
        )
      : await db.getAll('valuations');
  return records.sort(compareValuations);
}

export async function putValuation(db: CapitalDatabase, record: Valuation): Promise<void> {
  assertNonEmptyId(record);
  await db.put('valuations', record);
}

export async function deleteValuation(db: CapitalDatabase, id: string): Promise<void> {
  await db.delete('valuations', id);
}
