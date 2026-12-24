import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BASE_CURRENCY,
  type AssetClass,
  type BudgetCategory,
  type BudgetPlanEntry,
  type Holding,
  type Transaction,
} from '../domain';
import type { CapitalDatabase } from './db';
import {
  deleteAssetClass,
  deleteBudgetCategory,
  deleteHolding,
  getAssetClassUsage,
  getCategoryUsage,
  getHoldingUsage,
} from './deletions';
import { commitImportBatch, deleteImportBatch, listImportBatches } from './importBatches';
import {
  getAssetClass,
  getBudgetCategory,
  getHolding,
  listPlanEntries,
  listTransactions,
  putAssetClass,
  putBudgetCategory,
  putHolding,
  putPlanEntry,
  putTransaction,
  putValuation,
} from './repositories';
import { closeAndDeleteDb, openTestDb } from './test-utils';

const TS = '2026-12-24T10:00:00.000Z';
const META = { createdAt: TS, updatedAt: TS };

function category(id: string, extra: Partial<BudgetCategory> = {}): BudgetCategory {
  return { id, kind: 'expense', name: `K ${id}`, order: 0, archived: false, ...META, ...extra };
}

function planEntry(id: string, categoryId: string, month: string): BudgetPlanEntry {
  return { id, categoryId, month, amountMinor: 100, currency: BASE_CURRENCY, ...META };
}

function transaction(id: string, categoryId: string): Transaction {
  return {
    id,
    date: '2026-12-01',
    kind: 'expense',
    categoryId,
    amountMinor: 100,
    currency: BASE_CURRENCY,
    ...META,
  };
}

function holding(id: string, extra: Partial<Holding> = {}): Holding {
  return {
    id,
    assetClassId: 'cls',
    name: `Pozycja ${id}`,
    currency: BASE_CURRENCY,
    order: 0,
    archived: false,
    ...META,
    ...extra,
  };
}

function assetClass(id: string): AssetClass {
  return { id, name: `Klasa ${id}`, color: '#123456', order: 0, archived: false, ...META };
}

describe('storage/deletions', () => {
  let handle: { name: string; db: CapitalDatabase };
  let db: CapitalDatabase;

  beforeEach(async () => {
    handle = await openTestDb();
    db = handle.db;
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await closeAndDeleteDb(handle.db, handle.name);
  });

  describe('budget category', () => {
    it('deletes an empty category', async () => {
      await putBudgetCategory(db, category('a'));
      expect(await deleteBudgetCategory(db, 'a')).toEqual({
        status: 'deleted',
        usage: { transactions: 0, planEntries: 0 },
      });
      expect(await getBudgetCategory(db, 'a')).toBeUndefined();
    });

    it('deletes plan entries of the category and keeps those of others', async () => {
      await putBudgetCategory(db, category('a'));
      await putBudgetCategory(db, category('b'));
      await putPlanEntry(db, planEntry('p1', 'a', '2026-01'));
      await putPlanEntry(db, planEntry('p2', 'a', '2027-02'));
      await putPlanEntry(db, planEntry('p3', 'b', '2026-01'));

      expect(await getCategoryUsage(db, 'a')).toEqual({ transactions: 0, planEntries: 2 });
      expect((await deleteBudgetCategory(db, 'a')).status).toBe('deleted');
      expect((await listPlanEntries(db)).map((e) => e.id)).toEqual(['p3']);
    });

    it('refuses a category with transactions and changes nothing', async () => {
      await putBudgetCategory(db, category('a'));
      await putPlanEntry(db, planEntry('p1', 'a', '2026-01'));
      await putTransaction(db, transaction('t1', 'a'));

      expect(await deleteBudgetCategory(db, 'a')).toEqual({
        status: 'inUse',
        usage: { transactions: 1, planEntries: 1 },
      });
      expect(await getBudgetCategory(db, 'a')).toBeDefined();
      expect(await listPlanEntries(db)).toHaveLength(1);
      expect(await listTransactions(db)).toHaveLength(1);
    });

    it('rolls back plan entries when deleting the category fails', async () => {
      await putBudgetCategory(db, category('a'));
      await putPlanEntry(db, planEntry('p1', 'a', '2026-01'));
      const original = IDBObjectStore.prototype.delete;
      vi.spyOn(IDBObjectStore.prototype, 'delete').mockImplementation(function (
        this: IDBObjectStore,
        key,
      ) {
        if (this.name === 'budgetCategories') {
          throw new Error('disk');
        }
        return original.call(this, key);
      });

      await expect(deleteBudgetCategory(db, 'a')).rejects.toThrow('disk');
      expect(await getBudgetCategory(db, 'a')).toBeDefined();
      expect(await listPlanEntries(db)).toHaveLength(1);
    });

    it('leaves the import batch undoable after its category is deleted', async () => {
      await commitImportBatch(db, {
        batch: {
          id: 'batch',
          source: 'csv',
          fileName: 'x.csv',
          importedAt: TS,
          counts: { transactions: 1, categories: 2 },
          backupRef: 'b.json',
          ...META,
        },
        categories: [
          category('a', { importBatchId: 'batch' }),
          category('b', { importBatchId: 'batch' }),
        ],
        transactions: [{ ...transaction('t1', 'b'), importBatchId: 'batch' }],
      });
      expect((await deleteBudgetCategory(db, 'a')).status).toBe('deleted');
      expect(await deleteImportBatch(db, 'batch')).toEqual({
        transactions: 1,
        categories: 1,
        keptCategories: 0,
      });
      expect(await listImportBatches(db)).toEqual([]);
    });
  });

  describe('holding', () => {
    it('deletes a holding without history', async () => {
      await putHolding(db, holding('h'));
      expect((await deleteHolding(db, 'h')).status).toBe('deleted');
      expect(await getHolding(db, 'h')).toBeUndefined();
    });

    it('refuses a holding with a valuation', async () => {
      await putHolding(db, holding('h'));
      await putValuation(db, {
        id: 'v',
        holdingId: 'h',
        date: '2026-12-01',
        amountMinor: 1,
        currency: BASE_CURRENCY,
        ...META,
      });
      expect(await deleteHolding(db, 'h')).toEqual({
        status: 'inUse',
        usage: { valuations: 1, linkedCategories: 0 },
      });
      expect(await getHolding(db, 'h')).toBeDefined();
    });

    it('refuses a holding linked from an archived category', async () => {
      await putHolding(db, holding('h'));
      await putBudgetCategory(
        db,
        category('s', { kind: 'savings', archived: true, linkedHoldingId: 'h' }),
      );
      expect(await getHoldingUsage(db, 'h')).toEqual({ valuations: 0, linkedCategories: 1 });
      expect((await deleteHolding(db, 'h')).status).toBe('inUse');
    });
  });

  describe('asset class', () => {
    it('deletes an empty class', async () => {
      await putAssetClass(db, assetClass('cls'));
      expect((await deleteAssetClass(db, 'cls')).status).toBe('deleted');
      expect(await getAssetClass(db, 'cls')).toBeUndefined();
    });

    it('refuses a class with an archived holding', async () => {
      await putAssetClass(db, assetClass('cls'));
      await putHolding(db, holding('h', { archived: true }));
      expect(await deleteAssetClass(db, 'cls')).toEqual({
        status: 'inUse',
        usage: { holdings: 1, linkedCategories: 0 },
      });
    });

    it('refuses a linked class', async () => {
      await putAssetClass(db, assetClass('cls'));
      await putBudgetCategory(db, category('s', { kind: 'savings', linkedAssetClassId: 'cls' }));
      expect(await getAssetClassUsage(db, 'cls')).toEqual({ holdings: 0, linkedCategories: 1 });
      expect((await deleteAssetClass(db, 'cls')).status).toBe('inUse');
      expect(await getAssetClass(db, 'cls')).toBeDefined();
    });
  });

  it('reports unknown ids as notFound', async () => {
    expect(await deleteBudgetCategory(db, 'x')).toEqual({ status: 'notFound' });
    expect(await deleteHolding(db, 'x')).toEqual({ status: 'notFound' });
    expect(await deleteAssetClass(db, 'x')).toEqual({ status: 'notFound' });
  });
});
