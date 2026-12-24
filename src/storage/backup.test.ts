import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { BACKUP_SCHEMA_VERSION, type Transaction, type Valuation } from '../domain';
import { makeSyntheticBackupData } from '../domain/backup/test-fixtures';
import { exportAll, replaceAll } from './backup';
import { SCHEMA_VERSION, type CapitalDatabase } from './db';
import {
  putAssetClass,
  putBudgetCategory,
  putHolding,
  putPlanEntry,
  putTransaction,
  putValuation,
} from './repositories';
import { ensureSeeded } from './seed';
import { closeAndDeleteDb, openTestDb } from './test-utils';

describe('storage backup (exportAll / replaceAll)', () => {
  const opened: Array<{ db: CapitalDatabase; name: string }> = [];

  afterEach(async () => {
    while (opened.length > 0) {
      const entry = opened.pop()!;
      await closeAndDeleteDb(entry.db, entry.name);
    }
  });

  async function setupDb(): Promise<CapitalDatabase> {
    const entry = await openTestDb();
    opened.push(entry);
    return entry.db;
  }

  it('keeps SCHEMA_VERSION equal to BACKUP_SCHEMA_VERSION', () => {
    expect(SCHEMA_VERSION).toBe(BACKUP_SCHEMA_VERSION);
  });

  it('exportAll returns all 4 stores after seed + custom records including archived', async () => {
    const db = await setupDb();
    await ensureSeeded(db, {
      now: () => '2026-01-01T00:00:00.000Z',
      newId: (() => {
        let i = 0;
        return () => `seed-${++i}`;
      })(),
    });

    await putAssetClass(db, {
      id: 'archived-class',
      name: 'Archiwalna',
      color: '#112233',
      order: 99,
      archived: true,
      createdAt: '2026-01-02T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
    });
    await putHolding(db, {
      id: 'archived-holding',
      assetClassId: 'archived-class',
      name: 'Stara pozycja',
      currency: 'PLN',
      note: 'Notatka',
      order: 0,
      archived: true,
      createdAt: '2026-01-02T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
    });
    await putValuation(db, {
      id: 'val-archived',
      holdingId: 'archived-holding',
      date: '2026-01-03',
      amountMinor: 12_345,
      currency: 'PLN',
      createdAt: '2026-01-03T00:00:00.000Z',
      updatedAt: '2026-01-03T00:00:00.000Z',
    });

    const exported = await exportAll(db);

    expect(exported.settings.id).toBe('app');
    expect(exported.assetClasses.some((c) => c.id === 'archived-class' && c.archived)).toBe(true);
    expect(exported.holdings.some((h) => h.id === 'archived-holding' && h.archived)).toBe(true);
    expect(exported.valuations.some((v) => v.id === 'val-archived')).toBe(true);
    expect(exported.budgetCategories).toEqual([]);
    expect(exported.budgetPlanEntries).toEqual([]);
    expect(exported.transactions).toEqual([]);
  });

  it('exportAll returns budget records, including archived categories', async () => {
    const db = await setupDb();
    const data = makeSyntheticBackupData();
    await replaceAll(db, makeSyntheticBackupData());
    await putBudgetCategory(db, {
      id: 'bcat-9',
      kind: 'savings',
      name: 'Fundusz A',
      order: 3,
      archived: true,
      createdAt: '2026-04-01T00:00:00.000Z',
      updatedAt: '2026-04-01T00:00:00.000Z',
    });
    await putPlanEntry(db, {
      id: 'plan-9',
      categoryId: 'bcat-9',
      month: '2026-04',
      amountMinor: 700,
      currency: 'PLN',
      createdAt: '2026-04-01T00:00:00.000Z',
      updatedAt: '2026-04-01T00:00:00.000Z',
    });
    await putTransaction(db, {
      id: 'tx-9',
      date: '2026-04-02',
      kind: 'savings',
      categoryId: 'bcat-9',
      amountMinor: 700,
      currency: 'PLN',
      createdAt: '2026-04-02T00:00:00.000Z',
      updatedAt: '2026-04-02T00:00:00.000Z',
    });

    const exported = await exportAll(db);

    expect(exported.budgetCategories).toHaveLength(data.budgetCategories.length + 1);
    expect(exported.budgetCategories.filter((c) => c.archived).map((c) => c.id)).toEqual([
      'bcat-2',
      'bcat-9',
    ]);
    expect(exported.budgetPlanEntries).toHaveLength(data.budgetPlanEntries.length + 1);
    expect(exported.transactions).toHaveLength(data.transactions.length + 1);
    expect(exported.settings.budget).toEqual(data.settings.budget);
  });

  it('round-trips all 8 stores, including import batches, through replaceAll → exportAll', async () => {
    const db = await setupDb();
    const data = makeSyntheticBackupData();
    await replaceAll(db, data);

    const exported = await exportAll(db);
    const byId = <T extends { id: string }>(items: T[]) =>
      [...items].sort((a, b) => a.id.localeCompare(b.id));

    expect(exported.settings).toEqual(data.settings);
    for (const key of [
      'assetClasses',
      'holdings',
      'valuations',
      'budgetCategories',
      'budgetPlanEntries',
      'transactions',
      'importBatches',
    ] as const) {
      expect(byId<{ id: string }>(exported[key])).toEqual(byId<{ id: string }>(data[key]));
    }
    expect(exported.importBatches).toHaveLength(1);
  });

  it('replaceAll replaces all existing data and removes old records', async () => {
    const db = await setupDb();
    await ensureSeeded(db, {
      now: () => '2026-01-01T00:00:00.000Z',
      newId: (() => {
        let i = 0;
        return () => `old-${++i}`;
      })(),
    });

    const incoming = makeSyntheticBackupData();
    await replaceAll(db, incoming);

    const exported = await exportAll(db);
    expect(exported.settings).toEqual(incoming.settings);
    expect(exported.assetClasses).toEqual(incoming.assetClasses);
    expect(exported.holdings).toEqual(incoming.holdings);
    expect(exported.valuations).toEqual(incoming.valuations);
    expect(exported.budgetCategories).toEqual(incoming.budgetCategories);
    expect(exported.budgetPlanEntries).toEqual(incoming.budgetPlanEntries);
    expect(exported.transactions).toEqual(incoming.transactions);
  });

  it('replaceAll aborts atomically when a record at the end of valuations is missing id', async () => {
    const db = await setupDb();
    await ensureSeeded(db, {
      now: () => '2026-01-01T00:00:00.000Z',
      newId: (() => {
        let i = 0;
        return () => `before-${++i}`;
      })(),
    });
    const before = await exportAll(db);

    const broken = makeSyntheticBackupData();
    const badValuation = {
      holdingId: 'holding-1',
      date: '2026-03-01',
      amountMinor: 1000,
      currency: 'PLN',
      createdAt: '2026-03-01T00:00:00.000Z',
      updatedAt: '2026-03-01T00:00:00.000Z',
    } as unknown as Valuation;
    broken.valuations.push(badValuation);

    await expect(replaceAll(db, broken)).rejects.toThrow();

    const after = await exportAll(db);
    expect(after).toEqual(before);
  });

  it('replaceAll keeps all 7 stores unchanged when the last transaction is invalid', async () => {
    const db = await setupDb();
    const original = makeSyntheticBackupData();
    await replaceAll(db, original);
    const before = await exportAll(db);

    const broken = makeSyntheticBackupData();
    broken.assetClasses = [];
    broken.holdings = [];
    broken.valuations = [];
    broken.budgetCategories = broken.budgetCategories.slice(0, 1);
    broken.transactions.push({ date: '2026-05-01' } as unknown as Transaction);

    await expect(replaceAll(db, broken)).rejects.toThrow();

    const after = await exportAll(db);
    expect(after).toEqual(before);
    expect(after.budgetCategories).toHaveLength(original.budgetCategories.length);
  });
});
