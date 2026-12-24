import type { BudgetCategory } from '../budget/types';
import type { CategoryResolution, ImportCategoryKey } from './types';

/** Przycięta nazwa z pojedynczymi spacjami. */
export function normalizeCategoryName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

export function categoryKeyId(key: ImportCategoryKey): string {
  return `${key.kind}\u0000${normalizeCategoryName(key.name).toLocaleLowerCase('pl')}`;
}

/** Aktywna kategoria tego samego rodzaju o tej samej nazwie → existing; inaczej create. */
export function suggestCategoryResolutions(
  keys: readonly ImportCategoryKey[],
  categories: readonly BudgetCategory[],
): Map<string, CategoryResolution> {
  const active = new Map<string, string>();
  for (const category of categories) {
    const id = categoryKeyId(category);
    if (!category.archived && !active.has(id)) {
      active.set(id, category.id);
    }
  }
  const result = new Map<string, CategoryResolution>();
  for (const key of keys) {
    const id = categoryKeyId(key);
    const categoryId = active.get(id);
    result.set(
      id,
      categoryId === undefined ? { action: 'create' } : { action: 'existing', categoryId },
    );
  }
  return result;
}
