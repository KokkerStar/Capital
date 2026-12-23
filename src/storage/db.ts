import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { AppSettings, AssetClass, Holding, Valuation } from '../domain';
import { runMigrations } from './migrations';

export const DB_NAME = 'capital';
export const SCHEMA_VERSION = 1;

export interface CapitalDB extends DBSchema {
  settings: { key: 'app'; value: AppSettings };
  assetClasses: { key: string; value: AssetClass; indexes: { 'by-order': number } };
  holdings: { key: string; value: Holding; indexes: { 'by-assetClass': string } };
  valuations: {
    key: string;
    value: Valuation;
    indexes: { 'by-holding': string; 'by-holding-date': [string, string] };
  };
}

export type CapitalDatabase = IDBPDatabase<CapitalDB>;

export class StorageUnavailableError extends Error {
  constructor(message = 'IndexedDB is unavailable', options?: ErrorOptions) {
    super(message, options);
    this.name = 'StorageUnavailableError';
  }
}

export async function openCapitalDb(options?: {
  name?: string;
  onBlocking?: () => void;
}): Promise<CapitalDatabase> {
  if (typeof globalThis.indexedDB === 'undefined' || globalThis.indexedDB === null) {
    throw new StorageUnavailableError('IndexedDB is not supported in this environment');
  }

  const name = options?.name ?? DB_NAME;
  let database: CapitalDatabase | undefined;

  try {
    database = await openDB<CapitalDB>(name, SCHEMA_VERSION, {
      upgrade(db, oldVersion, newVersion, transaction) {
        runMigrations(db, oldVersion, newVersion ?? SCHEMA_VERSION, transaction);
      },
      blocking(_currentVersion, _blockedVersion, event) {
        if (database) {
          database.close();
        } else {
          (event.target as IDBDatabase | null)?.close();
        }
        options?.onBlocking?.();
      },
    });
    return database;
  } catch (error) {
    throw new StorageUnavailableError(`Failed to open IndexedDB "${name}"`, { cause: error });
  }
}
