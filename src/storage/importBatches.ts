import type { BudgetCategory, ImportBatch, Transaction } from '../domain';
import type { CapitalDatabase } from './db';

export interface ImportBatchWrite {
  batch: ImportBatch;
  categories: readonly BudgetCategory[];
  transactions: readonly Transaction[];
}

export interface ImportBatchDeletion {
  transactions: number;
  categories: number;
  keptCategories: number;
}

function abortQuietly(tx: { abort(): void; done: Promise<void> }): void {
  void tx.done.catch(() => undefined);
  try {
    tx.abort();
  } catch {
    // Transakcja mogła już zostać przerwana przez IndexedDB.
  }
}

/**
 * Zapis paczki importu (D23) w jednej transakcji: całość albo nic.
 * `add` zamiast `put`: kolizja id przerywa transakcję zamiast nadpisać istniejący rekord.
 */
export async function commitImportBatch(
  db: CapitalDatabase,
  input: ImportBatchWrite,
): Promise<void> {
  const tx = db.transaction(['budgetCategories', 'transactions', 'importBatches'], 'readwrite');
  try {
    for (const category of input.categories) {
      await tx.objectStore('budgetCategories').add(category);
    }
    for (const transaction of input.transactions) {
      await tx.objectStore('transactions').add(transaction);
    }
    await tx.objectStore('importBatches').add(input.batch);
    await tx.done;
  } catch (error) {
    abortQuietly(tx);
    throw error;
  }
}

/**
 * Cofnięcie paczki w jednej transakcji: usuwa jej transakcje, jej kategorie bez innych odwołań
 * (transakcje spoza paczki, wpisy planu) i rekord paczki. Nieznana paczka → null, bez zmian.
 */
export async function deleteImportBatch(
  db: CapitalDatabase,
  batchId: string,
): Promise<ImportBatchDeletion | null> {
  const tx = db.transaction(
    ['budgetCategories', 'transactions', 'budgetPlanEntries', 'importBatches'],
    'readwrite',
  );
  try {
    const batches = tx.objectStore('importBatches');
    if ((await batches.get(batchId)) === undefined) {
      await tx.done;
      return null;
    }

    const transactions = tx.objectStore('transactions');
    const batchTransactionIds = await transactions.index('by-importBatch').getAllKeys(batchId);
    for (const id of batchTransactionIds) {
      await transactions.delete(id);
    }

    const categories = tx.objectStore('budgetCategories');
    const planEntries = tx.objectStore('budgetPlanEntries');
    let deleted = 0;
    let kept = 0;
    for (const categoryId of await categories.index('by-importBatch').getAllKeys(batchId)) {
      const usedByTransaction = (await transactions.index('by-category').count(categoryId)) > 0;
      const usedByPlan =
        (await planEntries
          .index('by-category-month')
          .count(IDBKeyRange.bound([categoryId, ''], [categoryId, '\uffff']))) > 0;
      if (usedByTransaction || usedByPlan) {
        kept += 1;
      } else {
        await categories.delete(categoryId);
        deleted += 1;
      }
    }

    await batches.delete(batchId);
    await tx.done;
    return { transactions: batchTransactionIds.length, categories: deleted, keptCategories: kept };
  } catch (error) {
    abortQuietly(tx);
    throw error;
  }
}

/** Paczki od najnowszego `importedAt`. */
export async function listImportBatches(db: CapitalDatabase): Promise<ImportBatch[]> {
  const all = await db.getAll('importBatches');
  return all.sort((a, b) =>
    a.importedAt < b.importedAt ? 1 : a.importedAt > b.importedAt ? -1 : a.id.localeCompare(b.id),
  );
}
