import type { BackupData } from '../domain';
import type { CapitalDatabase } from './db';

const ALL_STORES = [
  'settings',
  'assetClasses',
  'holdings',
  'valuations',
  'budgetCategories',
  'budgetPlanEntries',
  'transactions',
  'importBatches',
] as const;

export async function exportAll(db: CapitalDatabase): Promise<BackupData> {
  const tx = db.transaction(ALL_STORES, 'readonly');
  const [
    settings,
    assetClasses,
    holdings,
    valuations,
    budgetCategories,
    budgetPlanEntries,
    transactions,
    importBatches,
  ] = await Promise.all([
    tx.objectStore('settings').get('app'),
    tx.objectStore('assetClasses').getAll(),
    tx.objectStore('holdings').getAll(),
    tx.objectStore('valuations').getAll(),
    tx.objectStore('budgetCategories').getAll(),
    tx.objectStore('budgetPlanEntries').getAll(),
    tx.objectStore('transactions').getAll(),
    tx.objectStore('importBatches').getAll(),
  ]);
  await tx.done;

  if (!settings) {
    throw new Error('AppSettings record not found');
  }

  return {
    settings,
    assetClasses,
    holdings,
    valuations,
    budgetCategories,
    budgetPlanEntries,
    transactions,
    importBatches,
  };
}

/** Pełna zamiana danych we wszystkich 8 store'ach w jednej transakcji (D12): całość albo nic. */
export async function replaceAll(db: CapitalDatabase, data: BackupData): Promise<void> {
  const tx = db.transaction(ALL_STORES, 'readwrite');
  const settingsStore = tx.objectStore('settings');
  const assetClassesStore = tx.objectStore('assetClasses');
  const holdingsStore = tx.objectStore('holdings');
  const valuationsStore = tx.objectStore('valuations');
  const categoriesStore = tx.objectStore('budgetCategories');
  const planEntriesStore = tx.objectStore('budgetPlanEntries');
  const transactionsStore = tx.objectStore('transactions');
  const importBatchesStore = tx.objectStore('importBatches');

  try {
    await Promise.all([
      settingsStore.clear(),
      assetClassesStore.clear(),
      holdingsStore.clear(),
      valuationsStore.clear(),
      categoriesStore.clear(),
      planEntriesStore.clear(),
      transactionsStore.clear(),
      importBatchesStore.clear(),
    ]);

    await settingsStore.put(data.settings);
    for (const item of data.assetClasses) {
      await assetClassesStore.put(item);
    }
    for (const item of data.holdings) {
      await holdingsStore.put(item);
    }
    for (const item of data.valuations) {
      await valuationsStore.put(item);
    }
    for (const item of data.budgetCategories) {
      await categoriesStore.put(item);
    }
    for (const item of data.budgetPlanEntries) {
      await planEntriesStore.put(item);
    }
    for (const item of data.transactions) {
      await transactionsStore.put(item);
    }
    for (const item of data.importBatches) {
      await importBatchesStore.put(item);
    }
    await tx.done;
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
