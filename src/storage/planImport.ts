import type { BudgetCategory, BudgetPlanEntry } from '../domain';
import type { CapitalDatabase } from './db';

export interface PlanImportWrite {
  categories: readonly BudgetCategory[];
  entries: readonly BudgetPlanEntry[];
}

/**
 * Zapis planu z pliku (T27, D30) w jednej transakcji: całość albo nic.
 * Istniejący wpis (kategoria, miesiąc) zachowuje `id` i `createdAt`, a dostaje nową kwotę.
 */
export async function commitPlanEntries(
  db: CapitalDatabase,
  input: PlanImportWrite,
): Promise<void> {
  const tx = db.transaction(['budgetCategories', 'budgetPlanEntries'], 'readwrite');
  try {
    const categories = tx.objectStore('budgetCategories');
    const planEntries = tx.objectStore('budgetPlanEntries');
    for (const category of input.categories) {
      await categories.add(category);
    }
    for (const entry of input.entries) {
      const category = await categories.get(entry.categoryId);
      if (!category || category.archived) {
        throw new Error(`Active category "${entry.categoryId}" not found`);
      }
      const existing = await planEntries
        .index('by-category-month')
        .get([entry.categoryId, entry.month]);
      await planEntries.put(
        existing
          ? { ...existing, amountMinor: entry.amountMinor, updatedAt: entry.updatedAt }
          : entry,
      );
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
