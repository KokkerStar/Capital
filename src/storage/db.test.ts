import 'fake-indexeddb/auto';
import { deleteDB } from 'idb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BASE_CURRENCY, DEFAULT_LOCALE, type AppSettings } from '../domain';
import {
  DB_NAME,
  SCHEMA_VERSION,
  StorageUnavailableError,
  openCapitalDb,
  type CapitalDatabase,
} from './db';
import { MIGRATIONS, runMigrations } from './migrations';
import { closeAndDeleteDb, openTestDb, uniqueDbName } from './test-utils';

describe('storage/db', () => {
  const openHandles: Array<{ db: CapitalDatabase; name: string }> = [];

  afterEach(async () => {
    while (openHandles.length > 0) {
      const handle = openHandles.pop();
      if (handle) {
        await closeAndDeleteDb(handle.db, handle.name);
      }
    }
  });

  it('opens a fresh database at schema v3 with all 8 object stores', async () => {
    const handle = await openTestDb();
    openHandles.push(handle);

    expect(DB_NAME).toBe('capital');
    expect(handle.db.version).toBe(3);
    expect(Array.from(handle.db.objectStoreNames).sort()).toEqual([
      'assetClasses',
      'budgetCategories',
      'budgetPlanEntries',
      'holdings',
      'importBatches',
      'settings',
      'transactions',
      'valuations',
    ]);
  });

  it('creates budget store indexes, with a unique (categoryId, month) index', async () => {
    const handle = await openTestDb();
    openHandles.push(handle);

    const tx = handle.db.transaction(
      ['budgetCategories', 'budgetPlanEntries', 'transactions'],
      'readonly',
    );
    const categories = tx.objectStore('budgetCategories');
    const planEntries = tx.objectStore('budgetPlanEntries');
    const transactions = tx.objectStore('transactions');

    expect(categories.keyPath).toBe('id');
    expect(Array.from(categories.indexNames).sort()).toEqual(['by-importBatch', 'by-kind']);

    expect(planEntries.keyPath).toBe('id');
    expect(Array.from(planEntries.indexNames).sort()).toEqual(['by-category-month', 'by-month']);
    const pairIndex = planEntries.index('by-category-month');
    expect(pairIndex.keyPath).toEqual(['categoryId', 'month']);
    expect(pairIndex.unique).toBe(true);

    expect(transactions.keyPath).toBe('id');
    expect(Array.from(transactions.indexNames).sort()).toEqual([
      'by-category',
      'by-date',
      'by-importBatch',
    ]);

    await tx.done;
  });

  it('keeps indexes and keyPaths of the v1 stores', async () => {
    const handle = await openTestDb();
    openHandles.push(handle);

    const tx = handle.db.transaction(
      ['settings', 'assetClasses', 'holdings', 'valuations'],
      'readonly',
    );
    const settingsStore = tx.objectStore('settings');
    const assetClassesStore = tx.objectStore('assetClasses');
    const holdingsStore = tx.objectStore('holdings');
    const valuationsStore = tx.objectStore('valuations');

    expect(settingsStore.keyPath).toBe('id');
    expect(Array.from(settingsStore.indexNames)).toEqual([]);

    expect(assetClassesStore.keyPath).toBe('id');
    expect(Array.from(assetClassesStore.indexNames)).toEqual(['by-order']);

    expect(holdingsStore.keyPath).toBe('id');
    expect(Array.from(holdingsStore.indexNames)).toEqual(['by-assetClass']);

    expect(valuationsStore.keyPath).toBe('id');
    expect(Array.from(valuationsStore.indexNames).sort()).toEqual([
      'by-holding',
      'by-holding-date',
    ]);

    await tx.done;
  });

  it('keeps MIGRATIONS.length equal to SCHEMA_VERSION', () => {
    expect(MIGRATIONS.length).toBe(SCHEMA_VERSION);
  });

  it('does not re-run migrations when oldVersion equals newVersion', () => {
    const createObjectStore = vi.fn();
    const fakeDb = { createObjectStore } as unknown as CapitalDatabase;
    const fakeTx = {} as Parameters<typeof runMigrations>[3];

    runMigrations(fakeDb, SCHEMA_VERSION, SCHEMA_VERSION, fakeTx);

    expect(createObjectStore).not.toHaveBeenCalled();
  });

  it('preserves saved data across reopen without re-running migrations', async () => {
    const name = uniqueDbName();
    const settings: AppSettings = {
      id: 'app',
      baseCurrency: BASE_CURRENCY,
      locale: DEFAULT_LOCALE,
      schemaVersion: SCHEMA_VERSION,
    };

    const firstDb = await openCapitalDb({ name });
    await firstDb.put('settings', settings);
    firstDb.close();

    const reopenedDb = await openCapitalDb({ name });
    openHandles.push({ db: reopenedDb, name });

    expect(reopenedDb.version).toBe(SCHEMA_VERSION);
    expect(await reopenedDb.get('settings', 'app')).toEqual(settings);
  });

  it('rejects with StorageUnavailableError when globalThis.indexedDB is undefined', async () => {
    const originalIndexedDb = globalThis.indexedDB;
    Object.defineProperty(globalThis, 'indexedDB', {
      value: undefined,
      configurable: true,
      writable: true,
    });

    try {
      await expect(openCapitalDb({ name: uniqueDbName() })).rejects.toBeInstanceOf(
        StorageUnavailableError,
      );
    } finally {
      Object.defineProperty(globalThis, 'indexedDB', {
        value: originalIndexedDb,
        configurable: true,
        writable: true,
      });
    }
  });

  it('wraps open errors in StorageUnavailableError with original error as cause', async () => {
    const originalIndexedDb = globalThis.indexedDB;
    const securityError = new Error('Private browsing blocked IndexedDB');
    const failingIndexedDb = {
      open: () => {
        throw securityError;
      },
    } as unknown as IDBFactory;

    Object.defineProperty(globalThis, 'indexedDB', {
      value: failingIndexedDb,
      configurable: true,
      writable: true,
    });

    try {
      let caught: unknown;
      try {
        await openCapitalDb({ name: uniqueDbName() });
      } catch (error) {
        caught = error;
      }

      expect(caught).toBeInstanceOf(StorageUnavailableError);
      expect((caught as StorageUnavailableError).cause).toBe(securityError);
    } finally {
      Object.defineProperty(globalThis, 'indexedDB', {
        value: originalIndexedDb,
        configurable: true,
        writable: true,
      });
    }
  });

  it('closes connection and calls onBlocking once when another connection upgrades the database', async () => {
    const name = uniqueDbName();
    const onBlocking = vi.fn();
    const db = await openCapitalDb({ name, onBlocking });

    try {
      const upgradeRequest = globalThis.indexedDB.open(name, SCHEMA_VERSION + 1);
      const upgradedDb = await new Promise<IDBDatabase>((resolve, reject) => {
        upgradeRequest.onblocked = () => reject(new Error('Upgrade should not stay blocked'));
        upgradeRequest.onerror = () => reject(upgradeRequest.error);
        upgradeRequest.onsuccess = () => resolve(upgradeRequest.result);
      });
      upgradedDb.close();

      expect(onBlocking).toHaveBeenCalledTimes(1);
      expect(() => db.transaction('settings', 'readonly')).toThrow();
    } finally {
      db.close();
      await deleteDB(name);
    }
  });
});
