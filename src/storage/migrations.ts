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

export const MIGRATIONS: readonly Migration[] = [migrateToV1];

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
