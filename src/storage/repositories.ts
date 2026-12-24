import {
  compareIsoDate,
  DEFAULT_LOCALE,
  type AppSettings,
  type AssetClass,
  type BudgetCategory,
  type BudgetKind,
  type BudgetPlanEntry,
  type Holding,
  type IsoDate,
  type IsoMonth,
  type Transaction,
  type Valuation,
} from '../domain';
import type { CapitalDatabase } from './db';

function assertNonEmptyId(record: { id: unknown }): void {
  if (typeof record.id !== 'string' || record.id.trim().length === 0) {
    throw new TypeError('Record id must be a non-empty string');
  }
}

function compareByOrderThenName(
  a: { order: number; name: string },
  b: { order: number; name: string },
): number {
  if (a.order !== b.order) {
    return a.order - b.order;
  }
  return a.name.localeCompare(b.name, DEFAULT_LOCALE);
}

function compareValuations(a: Valuation, b: Valuation): number {
  const dateCmp = compareIsoDate(a.date, b.date);
  if (dateCmp !== 0) {
    return dateCmp;
  }
  if (a.createdAt < b.createdAt) {
    return -1;
  }
  if (a.createdAt > b.createdAt) {
    return 1;
  }
  return 0;
}

export async function getSettings(db: CapitalDatabase): Promise<AppSettings | undefined> {
  return db.get('settings', 'app');
}

export async function putSettings(db: CapitalDatabase, settings: AppSettings): Promise<void> {
  assertNonEmptyId(settings);
  await db.put('settings', settings);
}

export async function listAssetClasses(
  db: CapitalDatabase,
  opts?: { includeArchived?: boolean },
): Promise<AssetClass[]> {
  const all = await db.getAllFromIndex('assetClasses', 'by-order');
  const filtered = opts?.includeArchived ? all : all.filter((item) => !item.archived);
  return filtered.sort(compareByOrderThenName);
}

export async function getAssetClass(
  db: CapitalDatabase,
  id: string,
): Promise<AssetClass | undefined> {
  return db.get('assetClasses', id);
}

export async function putAssetClass(db: CapitalDatabase, record: AssetClass): Promise<void> {
  assertNonEmptyId(record);
  await db.put('assetClasses', record);
}

export async function listHoldings(
  db: CapitalDatabase,
  opts?: { assetClassId?: string; includeArchived?: boolean },
): Promise<Holding[]> {
  const records =
    opts?.assetClassId !== undefined
      ? await db.getAllFromIndex('holdings', 'by-assetClass', opts.assetClassId)
      : await db.getAll('holdings');
  const filtered = opts?.includeArchived ? records : records.filter((item) => !item.archived);
  return filtered.sort(compareByOrderThenName);
}

export async function getHolding(db: CapitalDatabase, id: string): Promise<Holding | undefined> {
  return db.get('holdings', id);
}

export async function putHolding(db: CapitalDatabase, record: Holding): Promise<void> {
  assertNonEmptyId(record);
  await db.put('holdings', record);
}

/** Nowa pozycja z pierwszą wyceną (T39) w jednej transakcji: całość albo nic. */
export async function putHoldingWithValuation(
  db: CapitalDatabase,
  holding: Holding,
  valuation: Valuation,
): Promise<void> {
  assertNonEmptyId(holding);
  assertNonEmptyId(valuation);
  const tx = db.transaction(['holdings', 'valuations'], 'readwrite');
  try {
    await tx.objectStore('holdings').put(holding);
    await tx.objectStore('valuations').put(valuation);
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

export async function listValuations(
  db: CapitalDatabase,
  opts?: { holdingId?: string },
): Promise<Valuation[]> {
  const records =
    opts?.holdingId !== undefined
      ? await db.getAllFromIndex(
          'valuations',
          'by-holding-date',
          IDBKeyRange.bound([opts.holdingId, ''], [opts.holdingId, '\uffff']),
        )
      : await db.getAll('valuations');
  return records.sort(compareValuations);
}

export async function putValuation(db: CapitalDatabase, record: Valuation): Promise<void> {
  assertNonEmptyId(record);
  await db.put('valuations', record);
}

export async function deleteValuation(db: CapitalDatabase, id: string): Promise<void> {
  await db.delete('valuations', id);
}

// --- Budżet (T12) ---

const KIND_ORDER: Record<BudgetKind, number> = { income: 0, expense: 1, savings: 2 };

function compareStrings(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

function compareBudgetCategories(a: BudgetCategory, b: BudgetCategory): number {
  const kindCmp = KIND_ORDER[a.kind] - KIND_ORDER[b.kind];
  if (kindCmp !== 0) {
    return kindCmp;
  }
  return compareByOrderThenName(a, b);
}

function comparePlanEntries(a: BudgetPlanEntry, b: BudgetPlanEntry): number {
  return compareStrings(a.month, b.month) || compareStrings(a.categoryId, b.categoryId);
}

/** Kolejność D14: data, potem `createdAt`, potem `id`. */
function compareTransactions(a: Transaction, b: Transaction): number {
  return (
    compareStrings(a.date, b.date) ||
    compareStrings(a.createdAt, b.createdAt) ||
    compareStrings(a.id, b.id)
  );
}

function stringRange(from: string | undefined, to: string | undefined): IDBKeyRange | undefined {
  if (from !== undefined && to !== undefined) {
    return IDBKeyRange.bound(from, to);
  }
  if (from !== undefined) {
    return IDBKeyRange.lowerBound(from);
  }
  if (to !== undefined) {
    return IDBKeyRange.upperBound(to);
  }
  return undefined;
}

export async function listBudgetCategories(
  db: CapitalDatabase,
  opts?: { includeArchived?: boolean },
): Promise<BudgetCategory[]> {
  const all = await db.getAll('budgetCategories');
  const filtered = opts?.includeArchived ? all : all.filter((item) => !item.archived);
  return filtered.sort(compareBudgetCategories);
}

export async function getBudgetCategory(
  db: CapitalDatabase,
  id: string,
): Promise<BudgetCategory | undefined> {
  return db.get('budgetCategories', id);
}

export async function putBudgetCategory(
  db: CapitalDatabase,
  record: BudgetCategory,
): Promise<void> {
  assertNonEmptyId(record);
  await db.put('budgetCategories', record);
}

/** Zapis wielu kategorii w jednej transakcji (zamiana kolejności, D17). */
export async function putBudgetCategories(
  db: CapitalDatabase,
  records: readonly BudgetCategory[],
): Promise<void> {
  records.forEach(assertNonEmptyId);
  const tx = db.transaction('budgetCategories', 'readwrite');
  await Promise.all([...records.map((record) => tx.store.put(record)), tx.done]);
}

/** Wpisy planu posortowane po miesiącu, potem `categoryId`. Zakres miesięcy włącznie. */
export async function listPlanEntries(
  db: CapitalDatabase,
  opts?: { categoryId?: string; fromMonth?: IsoMonth; toMonth?: IsoMonth },
): Promise<BudgetPlanEntry[]> {
  let records: BudgetPlanEntry[];
  if (opts?.categoryId !== undefined) {
    records = await db.getAllFromIndex(
      'budgetPlanEntries',
      'by-category-month',
      IDBKeyRange.bound(
        [opts.categoryId, opts.fromMonth ?? ''],
        [opts.categoryId, opts.toMonth ?? '\uffff'],
      ),
    );
  } else {
    records = await db.getAllFromIndex(
      'budgetPlanEntries',
      'by-month',
      stringRange(opts?.fromMonth, opts?.toMonth),
    );
  }
  return records.sort(comparePlanEntries);
}

export async function getPlanEntry(
  db: CapitalDatabase,
  categoryId: string,
  month: IsoMonth,
): Promise<BudgetPlanEntry | undefined> {
  return db.getFromIndex('budgetPlanEntries', 'by-category-month', [categoryId, month]);
}

/** Drugi wpis dla tej samej pary (kategoria, miesiąc) z innym `id` odrzuca unikalny indeks. */
export async function putPlanEntry(db: CapitalDatabase, record: BudgetPlanEntry): Promise<void> {
  assertNonEmptyId(record);
  await db.put('budgetPlanEntries', record);
}

export async function deletePlanEntry(db: CapitalDatabase, id: string): Promise<void> {
  await db.delete('budgetPlanEntries', id);
}

/**
 * Transakcje w zakresie dat (włącznie), posortowane wg D14.
 * Zakres dotyczy daty transakcji, nie daty efektywnej: wywołujący, który liczy okres po dacie
 * efektywnej (przesunięcie późnych wpływów), poszerza `from` o miesiąc wstecz.
 */
export async function listTransactions(
  db: CapitalDatabase,
  opts?: { from?: IsoDate; to?: IsoDate; categoryId?: string },
): Promise<Transaction[]> {
  let records: Transaction[];
  if (opts?.categoryId !== undefined) {
    const from = opts.from;
    const to = opts.to;
    records = (await db.getAllFromIndex('transactions', 'by-category', opts.categoryId)).filter(
      (tx) => (from === undefined || tx.date >= from) && (to === undefined || tx.date <= to),
    );
  } else {
    records = await db.getAllFromIndex(
      'transactions',
      'by-date',
      stringRange(opts?.from, opts?.to),
    );
  }
  return records.sort(compareTransactions);
}

export async function getTransaction(
  db: CapitalDatabase,
  id: string,
): Promise<Transaction | undefined> {
  return db.get('transactions', id);
}

export async function putTransaction(db: CapitalDatabase, record: Transaction): Promise<void> {
  assertNonEmptyId(record);
  await db.put('transactions', record);
}

export async function deleteTransaction(db: CapitalDatabase, id: string): Promise<void> {
  await db.delete('transactions', id);
}
