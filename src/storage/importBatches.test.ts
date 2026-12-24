import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  BASE_CURRENCY,
  type BudgetCategory,
  type BudgetPlanEntry,
  type ImportBatch,
  type Transaction,
} from '../domain';
import type { CapitalDatabase } from './db';
import { commitImportBatch, deleteImportBatch, listImportBatches } from './importBatches';
import { putBudgetCategory, putPlanEntry, putTransaction } from './repositories';
import { closeAndDeleteDb, openTestDb } from './test-utils';

const TS = '2026-12-24T10:00:00.000Z';

function batch(id: string, importedAt = TS): ImportBatch {
  return {
    id,
    source: 'csv',
    fileName: 'eksport.csv',
    importedAt,
    counts: { transactions: 2, categories: 2 },
    backupRef: 'capital-backup-2026-12-24.json',
    createdAt: importedAt,
    updatedAt: importedAt,
  };
}

function category(id: string, importBatchId?: string): BudgetCategory {
  const record: BudgetCategory = {
    id,
    kind: 'expense',
    name: `Wydatek ${id}`,
    order: 0,
    archived: false,
    createdAt: TS,
    updatedAt: TS,
  };
  if (importBatchId !== undefined) record.importBatchId = importBatchId;
  return record;
}

function transaction(id: string, categoryId: string, importBatchId?: string): Transaction {
  const record: Transaction = {
    id,
    date: '2026-12-01',
    kind: 'expense',
    categoryId,
    amountMinor: 1_000,
    currency: BASE_CURRENCY,
    createdAt: TS,
    updatedAt: TS,
  };
  if (importBatchId !== undefined) record.importBatchId = importBatchId;
  return record;
}

const PLAN_ENTRY: BudgetPlanEntry = {
  id: 'plan-1',
  categoryId: 'cat-planned',
  month: '2026-12',
  amountMinor: 5_000,
  currency: BASE_CURRENCY,
  createdAt: TS,
  updatedAt: TS,
};

describe('storage/importBatches', () => {
  let handle: { name: string; db: CapitalDatabase };

  beforeEach(async () => {
    handle = await openTestDb();
  });

  afterEach(async () => {
    await closeAndDeleteDb(handle.db, handle.name);
  });

  it('commits categories, transactions and the batch record together', async () => {
    const { db } = handle;
    await commitImportBatch(db, {
      batch: batch('b1'),
      categories: [category('cat-new', 'b1')],
      transactions: [transaction('t1', 'cat-new', 'b1'), transaction('t2', 'cat-new', 'b1')],
    });

    expect(await db.getAll('importBatches')).toEqual([batch('b1')]);
    expect(await db.getAll('budgetCategories')).toEqual([category('cat-new', 'b1')]);
    expect((await db.getAll('transactions')).map((t) => t.id)).toEqual(['t1', 't2']);
  });

  it('writes nothing when a record in the middle collides with an existing id', async () => {
    const { db } = handle;
    await putTransaction(db, transaction('t-existing', 'cat-x'));

    await expect(
      commitImportBatch(db, {
        batch: batch('b1'),
        categories: [category('cat-new', 'b1')],
        transactions: [
          transaction('t1', 'cat-new', 'b1'),
          transaction('t-existing', 'cat-new', 'b1'),
          transaction('t3', 'cat-new', 'b1'),
        ],
      }),
    ).rejects.toThrow();

    expect(await db.getAll('importBatches')).toEqual([]);
    expect(await db.getAll('budgetCategories')).toEqual([]);
    expect(await db.getAll('transactions')).toEqual([transaction('t-existing', 'cat-x')]);
  });

  it('deletes only the batch records and keeps batch categories still referenced elsewhere', async () => {
    const { db } = handle;
    await putBudgetCategory(db, category('cat-own'));
    await putTransaction(db, transaction('t-own', 'cat-own'));
    await commitImportBatch(db, {
      batch: batch('b1'),
      categories: [
        category('cat-free', 'b1'),
        category('cat-manual', 'b1'),
        category('cat-planned', 'b1'),
      ],
      transactions: [
        transaction('t1', 'cat-free', 'b1'),
        transaction('t2', 'cat-own', 'b1'),
        transaction('t3', 'cat-manual', 'b1'),
      ],
    });
    await putTransaction(db, transaction('t-manual', 'cat-manual'));
    await putPlanEntry(db, PLAN_ENTRY);
    await commitImportBatch(db, { batch: batch('b2'), categories: [], transactions: [] });

    const result = await deleteImportBatch(db, 'b1');

    expect(result).toEqual({ transactions: 3, categories: 1, keptCategories: 2 });
    expect((await db.getAll('transactions')).map((t) => t.id).sort()).toEqual([
      't-manual',
      't-own',
    ]);
    expect((await db.getAll('budgetCategories')).map((c) => c.id).sort()).toEqual([
      'cat-manual',
      'cat-own',
      'cat-planned',
    ]);
    expect((await db.getAll('importBatches')).map((b) => b.id)).toEqual(['b2']);
    expect(await db.getAll('budgetPlanEntries')).toEqual([PLAN_ENTRY]);
  });

  it('returns null for an unknown batch and changes nothing', async () => {
    const { db } = handle;
    await putTransaction(db, transaction('t1', 'cat-x', 'b-missing'));
    expect(await deleteImportBatch(db, 'b-missing')).toBeNull();
    expect(await db.getAll('transactions')).toHaveLength(1);
  });

  it('lists batches from the newest importedAt', async () => {
    const { db } = handle;
    await commitImportBatch(db, {
      batch: batch('b-old', '2026-12-01T10:00:00.000Z'),
      categories: [],
      transactions: [],
    });
    await commitImportBatch(db, {
      batch: batch('b-new', '2026-12-20T10:00:00.000Z'),
      categories: [],
      transactions: [],
    });
    expect((await listImportBatches(db)).map((b) => b.id)).toEqual(['b-new', 'b-old']);
  });
});
