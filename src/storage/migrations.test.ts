import 'fake-indexeddb/auto';
import { deleteDB, openDB } from 'idb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BASE_CURRENCY, DEFAULT_LOCALE, type AppSettings } from '../domain';
import { SCHEMA_VERSION, openCapitalDb, type CapitalDB, type CapitalDatabase } from './db';
import { MIGRATIONS, runMigrations } from './migrations';
import { uniqueDbName } from './test-utils';

const TS = '2026-01-01T10:00:00.000Z';

const V1_SETTINGS: AppSettings = {
  id: 'app',
  baseCurrency: BASE_CURRENCY,
  locale: DEFAULT_LOCALE,
  schemaVersion: 1,
};

const V1_CLASS = {
  id: 'class-a',
  name: 'Klasa A',
  color: '#2563eb',
  order: 0,
  archived: false,
  createdAt: TS,
  updatedAt: TS,
};

const V1_HOLDING = {
  id: 'holding-1',
  assetClassId: 'class-a',
  name: 'Fundusz A',
  currency: BASE_CURRENCY,
  note: 'Notatka',
  order: 0,
  archived: false,
  createdAt: TS,
  updatedAt: TS,
};

const V1_VALUATIONS = [
  {
    id: 'val-1',
    holdingId: 'holding-1',
    date: '2026-01-15',
    amountMinor: 100_000,
    currency: BASE_CURRENCY,
    createdAt: TS,
    updatedAt: TS,
  },
  {
    id: 'val-2',
    holdingId: 'holding-1',
    date: '2026-02-15',
    amountMinor: -2_500,
    currency: BASE_CURRENCY,
    importBatchId: 'batch-1',
    createdAt: TS,
    updatedAt: TS,
  },
] as const;

/** Tworzy bazę tak, jak zrobiłaby to aplikacja sprzed T12 (tylko migracja v1). */
async function createV1Database(name: string, withSettings = true): Promise<void> {
  const db = await openDB<CapitalDB>(name, 1, {
    upgrade(database, oldVersion, _newVersion, tx) {
      runMigrations(database, oldVersion, 1, tx);
    },
  });
  if (withSettings) {
    await db.put('settings', V1_SETTINGS);
  }
  await db.put('assetClasses', V1_CLASS);
  await db.put('holdings', V1_HOLDING);
  for (const valuation of V1_VALUATIONS) {
    await db.put('valuations', { ...valuation });
  }
  db.close();
}

describe('storage/migrations v1 → v2', () => {
  const names: string[] = [];
  const open: CapitalDatabase[] = [];

  afterEach(async () => {
    while (open.length > 0) {
      open.pop()?.close();
    }
    while (names.length > 0) {
      await deleteDB(names.pop()!);
    }
  });

  it('has one migration per schema version', () => {
    expect(SCHEMA_VERSION).toBe(3);
    expect(MIGRATIONS.length).toBe(3);
  });

  it('keeps every v1 record intact, adds empty budget stores and bumps settings.schemaVersion', async () => {
    const name = uniqueDbName();
    names.push(name);
    await createV1Database(name);

    const db = await openCapitalDb({ name });
    open.push(db);

    expect(db.version).toBe(SCHEMA_VERSION);
    expect(await db.get('settings', 'app')).toEqual({ ...V1_SETTINGS, schemaVersion: 3 });
    expect(await db.getAll('assetClasses')).toEqual([V1_CLASS]);
    expect(await db.getAll('holdings')).toEqual([V1_HOLDING]);
    expect(await db.getAll('valuations')).toEqual(V1_VALUATIONS);
    expect(await db.getAll('budgetCategories')).toEqual([]);
    expect(await db.getAll('budgetPlanEntries')).toEqual([]);
    expect(await db.getAll('transactions')).toEqual([]);
    expect(await db.getAllFromIndex('valuations', 'by-holding', 'holding-1')).toHaveLength(2);
  });

  it('migrates a v1 database without a settings record without creating one', async () => {
    const name = uniqueDbName();
    names.push(name);
    await createV1Database(name, false);

    const db = await openCapitalDb({ name });
    open.push(db);

    expect(await db.get('settings', 'app')).toBeUndefined();
    expect(await db.getAll('holdings')).toEqual([V1_HOLDING]);
  });

  it('runs 0 → 2 and 1 → 2 against the migration list without throwing', () => {
    const store = { createIndex: vi.fn() };
    const settingsStore = { get: vi.fn(() => Promise.resolve(undefined)), put: vi.fn() };
    const fakeDb = { createObjectStore: vi.fn(() => store) } as unknown as CapitalDatabase;
    const fakeTx = { objectStore: vi.fn(() => settingsStore) } as unknown as Parameters<
      typeof runMigrations
    >[3];

    expect(() => runMigrations(fakeDb, 0, 2, fakeTx)).not.toThrow();
    expect(fakeDb.createObjectStore).toHaveBeenCalledTimes(7);

    const fakeDb2 = { createObjectStore: vi.fn(() => store) } as unknown as CapitalDatabase;
    expect(() => runMigrations(fakeDb2, 1, 2, fakeTx)).not.toThrow();
    expect(fakeDb2.createObjectStore).toHaveBeenCalledTimes(3);
  });

  it('calls onBlocking on an open v1 connection when the app upgrades to v2', async () => {
    const name = uniqueDbName();
    names.push(name);
    const onBlocking = vi.fn();
    const v1 = await openDB<CapitalDB>(name, 1, {
      upgrade(database, oldVersion, _newVersion, tx) {
        runMigrations(database, oldVersion, 1, tx);
      },
      blocking() {
        v1.close();
        onBlocking();
      },
    });

    const db = await openCapitalDb({ name });
    open.push(db);

    expect(onBlocking).toHaveBeenCalledTimes(1);
    expect(db.version).toBe(SCHEMA_VERSION);
  });
});

const V2_CATEGORY = {
  id: 'bcat-1',
  kind: 'expense',
  name: 'Wydatek A',
  order: 0,
  archived: false,
  importBatchId: 'batch-old',
  createdAt: TS,
  updatedAt: TS,
} as const;

const V2_TRANSACTION = {
  id: 'tx-1',
  date: '2026-01-10',
  kind: 'expense',
  categoryId: 'bcat-1',
  amountMinor: 1_000,
  currency: BASE_CURRENCY,
  importBatchId: 'batch-old',
  createdAt: TS,
  updatedAt: TS,
} as const;

const V2_PLAN_ENTRY = {
  id: 'plan-1',
  categoryId: 'bcat-1',
  month: '2026-01',
  amountMinor: 2_000,
  currency: BASE_CURRENCY,
  createdAt: TS,
  updatedAt: TS,
} as const;

/** Tworzy bazę tak, jak zrobiłaby to aplikacja sprzed T20 (migracje v1 i v2). */
async function createV2Database(name: string): Promise<void> {
  const db = await openDB<CapitalDB>(name, 2, {
    upgrade(database, oldVersion, _newVersion, tx) {
      runMigrations(database, oldVersion, 2, tx);
    },
  });
  await db.put('settings', { ...V1_SETTINGS, schemaVersion: 2 });
  await db.put('assetClasses', V1_CLASS);
  await db.put('holdings', V1_HOLDING);
  for (const valuation of V1_VALUATIONS) {
    await db.put('valuations', { ...valuation });
  }
  await db.put('budgetCategories', { ...V2_CATEGORY });
  await db.put('transactions', { ...V2_TRANSACTION });
  await db.put('budgetPlanEntries', { ...V2_PLAN_ENTRY });
  db.close();
}

describe('storage/migrations v2 → v3', () => {
  const names: string[] = [];
  const open: CapitalDatabase[] = [];

  afterEach(async () => {
    while (open.length > 0) {
      open.pop()?.close();
    }
    while (names.length > 0) {
      await deleteDB(names.pop()!);
    }
  });

  it('keeps every v2 record intact, adds importBatches and batch indexes, bumps schemaVersion', async () => {
    const name = uniqueDbName();
    names.push(name);
    await createV2Database(name);

    const db = await openCapitalDb({ name });
    open.push(db);

    expect(db.version).toBe(3);
    expect(await db.get('settings', 'app')).toEqual({ ...V1_SETTINGS, schemaVersion: 3 });
    expect(await db.getAll('assetClasses')).toEqual([V1_CLASS]);
    expect(await db.getAll('holdings')).toEqual([V1_HOLDING]);
    expect(await db.getAll('valuations')).toEqual(V1_VALUATIONS);
    expect(await db.getAll('budgetCategories')).toEqual([V2_CATEGORY]);
    expect(await db.getAll('transactions')).toEqual([V2_TRANSACTION]);
    expect(await db.getAll('budgetPlanEntries')).toEqual([V2_PLAN_ENTRY]);
    expect(await db.getAll('importBatches')).toEqual([]);
    expect(await db.getAllFromIndex('transactions', 'by-importBatch', 'batch-old')).toEqual([
      V2_TRANSACTION,
    ]);
    expect(await db.getAllFromIndex('budgetCategories', 'by-importBatch', 'batch-old')).toEqual([
      V2_CATEGORY,
    ]);
  });
});
