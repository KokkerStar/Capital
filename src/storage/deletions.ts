import type { IDBPTransaction } from 'idb';
import type { CapitalDB, CapitalDatabase } from './db';

export type CategoryUsage = { transactions: number; planEntries: number };
export type HoldingUsage = { valuations: number; linkedCategories: number };
export type AssetClassUsage = { holdings: number; linkedCategories: number };

/** `inUse` = element ma historię (D28); baza pozostaje bez zmian. */
export type DeletionResult<U> =
  { status: 'deleted'; usage: U } | { status: 'inUse'; usage: U } | { status: 'notFound' };

const CATEGORY_STORES = ['budgetCategories', 'transactions', 'budgetPlanEntries'] as const;
const HOLDING_STORES = ['holdings', 'valuations', 'budgetCategories'] as const;
const CLASS_STORES = ['assetClasses', 'holdings', 'budgetCategories'] as const;

type Tx<Stores extends readonly (keyof CapitalStores)[]> = IDBPTransaction<
  CapitalDB,
  Stores,
  IDBTransactionMode
>;
type CapitalStores = Pick<
  CapitalDB,
  | 'budgetCategories'
  | 'transactions'
  | 'budgetPlanEntries'
  | 'holdings'
  | 'valuations'
  | 'assetClasses'
>;

function planRange(categoryId: string): IDBKeyRange {
  return IDBKeyRange.bound([categoryId, ''], [categoryId, '\uffff']);
}

async function categoryUsage(
  tx: Tx<typeof CATEGORY_STORES>,
  categoryId: string,
): Promise<CategoryUsage> {
  return {
    transactions: await tx.objectStore('transactions').index('by-category').count(categoryId),
    planEntries: await tx
      .objectStore('budgetPlanEntries')
      .index('by-category-month')
      .count(planRange(categoryId)),
  };
}

async function holdingUsage(
  tx: Tx<typeof HOLDING_STORES>,
  holdingId: string,
): Promise<HoldingUsage> {
  const categories = await tx.objectStore('budgetCategories').getAll();
  return {
    valuations: await tx.objectStore('valuations').index('by-holding').count(holdingId),
    linkedCategories: categories.filter((c) => c.linkedHoldingId === holdingId).length,
  };
}

async function assetClassUsage(
  tx: Tx<typeof CLASS_STORES>,
  assetClassId: string,
): Promise<AssetClassUsage> {
  const categories = await tx.objectStore('budgetCategories').getAll();
  return {
    holdings: await tx.objectStore('holdings').index('by-assetClass').count(assetClassId),
    linkedCategories: categories.filter((c) => c.linkedAssetClassId === assetClassId).length,
  };
}

/** Czeka na koniec transakcji, a przy błędzie wycofuje całość. */
async function settle<T>(
  tx: { abort(): void; done: Promise<void> },
  work: () => Promise<T>,
): Promise<T> {
  try {
    const result = await work();
    await tx.done;
    return result;
  } catch (error) {
    void tx.done.catch(() => undefined);
    try {
      tx.abort();
    } catch {
      // Transakcja mogła już zostać przerwana przez IndexedDB.
    }
    throw error;
  }
}

export async function getCategoryUsage(db: CapitalDatabase, id: string): Promise<CategoryUsage> {
  return categoryUsage(db.transaction(CATEGORY_STORES), id);
}

export async function getHoldingUsage(db: CapitalDatabase, id: string): Promise<HoldingUsage> {
  return holdingUsage(db.transaction(HOLDING_STORES), id);
}

export async function getAssetClassUsage(
  db: CapitalDatabase,
  id: string,
): Promise<AssetClassUsage> {
  return assetClassUsage(db.transaction(CLASS_STORES), id);
}

/** Usuwa kategorię bez transakcji razem z jej wpisami planu (D28). */
export async function deleteBudgetCategory(
  db: CapitalDatabase,
  id: string,
): Promise<DeletionResult<CategoryUsage>> {
  const tx = db.transaction(CATEGORY_STORES, 'readwrite');
  return settle(tx, async () => {
    const categories = tx.objectStore('budgetCategories');
    if ((await categories.getKey(id)) === undefined) {
      return { status: 'notFound' };
    }
    const usage = await categoryUsage(tx, id);
    if (usage.transactions > 0) {
      return { status: 'inUse', usage };
    }
    const planEntries = tx.objectStore('budgetPlanEntries');
    for (const key of await planEntries.index('by-category-month').getAllKeys(planRange(id))) {
      await planEntries.delete(key);
    }
    await categories.delete(id);
    return { status: 'deleted', usage };
  });
}

export async function deleteHolding(
  db: CapitalDatabase,
  id: string,
): Promise<DeletionResult<HoldingUsage>> {
  const tx = db.transaction(HOLDING_STORES, 'readwrite');
  return settle(tx, async () => {
    const holdings = tx.objectStore('holdings');
    if ((await holdings.getKey(id)) === undefined) {
      return { status: 'notFound' };
    }
    const usage = await holdingUsage(tx, id);
    if (usage.valuations > 0 || usage.linkedCategories > 0) {
      return { status: 'inUse', usage };
    }
    await holdings.delete(id);
    return { status: 'deleted', usage };
  });
}

export async function deleteAssetClass(
  db: CapitalDatabase,
  id: string,
): Promise<DeletionResult<AssetClassUsage>> {
  const tx = db.transaction(CLASS_STORES, 'readwrite');
  return settle(tx, async () => {
    const assetClasses = tx.objectStore('assetClasses');
    if ((await assetClasses.getKey(id)) === undefined) {
      return { status: 'notFound' };
    }
    const usage = await assetClassUsage(tx, id);
    if (usage.holdings > 0 || usage.linkedCategories > 0) {
      return { status: 'inUse', usage };
    }
    await assetClasses.delete(id);
    return { status: 'deleted', usage };
  });
}
