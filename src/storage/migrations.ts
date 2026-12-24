import type { IDBPDatabase, IDBPTransaction, StoreNames } from 'idb';
import type { CapitalDB } from './db';

export type Migration = (
  db: IDBPDatabase<CapitalDB>,
  tx: IDBPTransaction<CapitalDB, StoreNames<CapitalDB>[], 'versionchange'>,
) => void;

const migrateToV1: Migration = (db) => {
  db.createObjectStore('settings', { keyPath: 'id' });

  const assetClasses = db.createObjectStore('assetClasses', { keyPath: 'id' });
  assetClasses.createIndex('by-order', 'order');

  const holdings = db.createObjectStore('holdings', { keyPath: 'id' });
  holdings.createIndex('by-assetClass', 'assetClassId');

  const valuations = db.createObjectStore('valuations', { keyPath: 'id' });
  valuations.createIndex('by-holding', 'holdingId');
  valuations.createIndex('by-holding-date', ['holdingId', 'date']);
};

/**
 * v1 → v2 (T12, D16): nowe store'y budżetu. Dane v1 zostają nietknięte; rekord ustawień
 * (jeśli istnieje) dostaje `schemaVersion: 2` w tej samej transakcji `versionchange`.
 */
const migrateToV2: Migration = (db, tx) => {
  const categories = db.createObjectStore('budgetCategories', { keyPath: 'id' });
  categories.createIndex('by-kind', 'kind');

  const planEntries = db.createObjectStore('budgetPlanEntries', { keyPath: 'id' });
  planEntries.createIndex('by-category-month', ['categoryId', 'month'], { unique: true });
  planEntries.createIndex('by-month', 'month');

  const transactions = db.createObjectStore('transactions', { keyPath: 'id' });
  transactions.createIndex('by-date', 'date');
  transactions.createIndex('by-category', 'categoryId');

  const settingsStore = tx.objectStore('settings');
  void settingsStore.get('app').then((settings) => {
    if (settings !== undefined) {
      return settingsStore.put({ ...settings, schemaVersion: 2 });
    }
    return undefined;
  });
};

/**
 * v2 → v3 (T20, D23): store paczek importu i indeksy `by-importBatch` do cofania paczki.
 * Dane v2 zostają nietknięte; rekord ustawień (jeśli istnieje) dostaje `schemaVersion: 3`.
 */
const migrateToV3: Migration = (db, tx) => {
  db.createObjectStore('importBatches', { keyPath: 'id' });
  tx.objectStore('transactions').createIndex('by-importBatch', 'importBatchId');
  tx.objectStore('budgetCategories').createIndex('by-importBatch', 'importBatchId');

  const settingsStore = tx.objectStore('settings');
  void settingsStore.get('app').then((settings) => {
    if (settings !== undefined) {
      return settingsStore.put({ ...settings, schemaVersion: 3 });
    }
    return undefined;
  });
};

export const MIGRATIONS: readonly Migration[] = [migrateToV1, migrateToV2, migrateToV3];

export function runMigrations(
  db: IDBPDatabase<CapitalDB>,
  oldVersion: number,
  newVersion: number,
  tx: IDBPTransaction<CapitalDB, StoreNames<CapitalDB>[], 'versionchange'>,
): void {
  if (oldVersion < 0 || newVersion > MIGRATIONS.length) {
    throw new RangeError(`Unsupported migration range: ${oldVersion} -> ${newVersion}`);
  }

  for (let version = oldVersion; version < newVersion; version += 1) {
    const migration = MIGRATIONS[version];
    if (!migration) {
      throw new RangeError(`Missing migration for schema version ${version + 1}`);
    }
    migration(db, tx);
  }
}
