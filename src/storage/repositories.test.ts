import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  BASE_CURRENCY,
  DEFAULT_LOCALE,
  type AppSettings,
  type AssetClass,
  type BudgetCategory,
  type BudgetPlanEntry,
  type Holding,
  type Transaction,
  type Valuation,
} from '../domain';
import type { CapitalDatabase } from './db';
import {
  deletePlanEntry,
  deleteTransaction,
  deleteValuation,
  getBudgetCategory,
  getPlanEntry,
  getTransaction,
  listBudgetCategories,
  listPlanEntries,
  listTransactions,
  putBudgetCategories,
  putBudgetCategory,
  putPlanEntry,
  putTransaction,
  getAssetClass,
  getHolding,
  getSettings,
  listAssetClasses,
  listHoldings,
  listValuations,
  putAssetClass,
  putHolding,
  putHoldingWithValuation,
  putSettings,
  putValuation,
} from './repositories';
import { closeAndDeleteDb, openTestDb } from './test-utils';

const NOW = '2026-12-19T12:00:00.000Z';

function makeAssetClass(overrides: Partial<AssetClass> = {}): AssetClass {
  return {
    id: 'cls-1',
    name: 'Akcje',
    color: '#2563eb',
    order: 0,
    archived: false,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeHolding(overrides: Partial<Holding> = {}): Holding {
  return {
    id: 'hold-1',
    assetClassId: 'cls-1',
    name: 'ETF Global',
    currency: BASE_CURRENCY,
    order: 0,
    archived: false,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeValuation(overrides: Partial<Valuation> = {}): Valuation {
  return {
    id: 'val-1',
    holdingId: 'hold-1',
    date: '2026-12-01',
    amountMinor: 100000,
    currency: BASE_CURRENCY,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

describe('storage/repositories', () => {
  let db: CapitalDatabase;
  let dbName: string;

  beforeEach(async () => {
    const handle = await openTestDb();
    db = handle.db;
    dbName = handle.name;
  });

  afterEach(async () => {
    await closeAndDeleteDb(db, dbName);
  });

  it('lists asset classes sorted by order, then name', async () => {
    await putAssetClass(db, makeAssetClass({ id: 'c2', name: 'Krypto', order: 2 }));
    await putAssetClass(db, makeAssetClass({ id: 'c0b', name: 'Złoto', order: 0 }));
    await putAssetClass(db, makeAssetClass({ id: 'c1', name: 'Obligacje', order: 1 }));
    await putAssetClass(db, makeAssetClass({ id: 'c0a', name: 'Akcje', order: 0 }));

    const listed = await listAssetClasses(db);
    expect(listed.map((c) => c.id)).toEqual(['c0a', 'c0b', 'c1', 'c2']);
  });

  it('omits archived asset classes by default and includes them when includeArchived is true', async () => {
    await putAssetClass(db, makeAssetClass({ id: 'active', name: 'Akcje', order: 0 }));
    await putAssetClass(
      db,
      makeAssetClass({ id: 'arch', name: 'Krypto', order: 1, archived: true }),
    );

    expect((await listAssetClasses(db)).map((c) => c.id)).toEqual(['active']);
    expect((await listAssetClasses(db, { includeArchived: true })).map((c) => c.id)).toEqual([
      'active',
      'arch',
    ]);
  });

  it('upserts an existing asset class on putAssetClass with the same id', async () => {
    await putAssetClass(db, makeAssetClass({ id: 'c1', name: 'Akcje', order: 0 }));
    await putAssetClass(
      db,
      makeAssetClass({
        id: 'c1',
        name: 'Akcje globalne',
        order: 0,
        updatedAt: '2026-12-19T13:00:00.000Z',
      }),
    );

    const all = await listAssetClasses(db);
    expect(all).toHaveLength(1);
    expect(all[0]?.name).toBe('Akcje globalne');
    expect((await getAssetClass(db, 'c1'))?.name).toBe('Akcje globalne');
  });

  it('filters holdings by assetClassId and sorts by order then name', async () => {
    await putHolding(db, makeHolding({ id: 'a2', assetClassId: 'A', name: 'Second', order: 2 }));
    await putHolding(db, makeHolding({ id: 'b1', assetClassId: 'B', name: 'Other', order: 0 }));
    await putHolding(db, makeHolding({ id: 'a0', assetClassId: 'A', name: 'First', order: 0 }));
    await putHolding(
      db,
      makeHolding({ id: 'a1-arch', assetClassId: 'A', name: 'Archived', order: 1, archived: true }),
    );

    const activeInA = await listHoldings(db, { assetClassId: 'A' });
    expect(activeInA.map((h) => h.id)).toEqual(['a0', 'a2']);

    const allInA = await listHoldings(db, { assetClassId: 'A', includeArchived: true });
    expect(allInA.map((h) => h.id)).toEqual(['a0', 'a1-arch', 'a2']);

    const allActive = await listHoldings(db);
    expect(allActive.map((h) => h.id)).toEqual(['a0', 'b1', 'a2']);
  });

  it('lists valuations for a holding sorted ascending by date, breaking ties by createdAt', async () => {
    await putValuation(
      db,
      makeValuation({
        id: 'v-dec-later',
        holdingId: 'H1',
        date: '2026-12-01',
        createdAt: '2026-12-01T15:00:00.000Z',
      }),
    );
    await putValuation(
      db,
      makeValuation({
        id: 'v-nov',
        holdingId: 'H1',
        date: '2026-11-01',
        createdAt: '2026-11-01T10:00:00.000Z',
      }),
    );
    await putValuation(
      db,
      makeValuation({
        id: 'v-dec-earlier',
        holdingId: 'H1',
        date: '2026-12-01',
        createdAt: '2026-12-01T09:00:00.000Z',
      }),
    );
    await putValuation(
      db,
      makeValuation({
        id: 'v-other-holding',
        holdingId: 'H2',
        date: '2026-10-01',
        createdAt: '2026-10-01T10:00:00.000Z',
      }),
    );

    const forH1 = await listValuations(db, { holdingId: 'H1' });
    expect(forH1.map((v) => v.id)).toEqual(['v-nov', 'v-dec-earlier', 'v-dec-later']);

    const all = await listValuations(db);
    expect(all.map((v) => v.id)).toEqual([
      'v-other-holding',
      'v-nov',
      'v-dec-earlier',
      'v-dec-later',
    ]);
  });

  it('deletes a single valuation without affecting other valuations', async () => {
    await putValuation(db, makeValuation({ id: 'v1', holdingId: 'H1', date: '2026-11-01' }));
    await putValuation(db, makeValuation({ id: 'v2', holdingId: 'H1', date: '2026-12-01' }));

    await deleteValuation(db, 'v1');

    const remaining = await listValuations(db, { holdingId: 'H1' });
    expect(remaining.map((v) => v.id)).toEqual(['v2']);
  });

  it('stores and reads negative valuation amounts unchanged (D6)', async () => {
    const negative = makeValuation({ id: 'v-neg', holdingId: 'H1', amountMinor: -500 });
    await putValuation(db, negative);

    const [loaded] = await listValuations(db, { holdingId: 'H1' });
    expect(loaded).toEqual(negative);
    expect(loaded?.amountMinor).toBe(-500);
  });

  it('rejects put* with empty id with TypeError and writes nothing', async () => {
    await expect(
      putSettings(db, {
        id: '' as 'app',
        baseCurrency: BASE_CURRENCY,
        locale: DEFAULT_LOCALE,
        schemaVersion: 1,
      }),
    ).rejects.toThrow(TypeError);

    await expect(putAssetClass(db, makeAssetClass({ id: '' }))).rejects.toThrow(TypeError);
    await expect(putHolding(db, makeHolding({ id: '' }))).rejects.toThrow(TypeError);
    await expect(putValuation(db, makeValuation({ id: '' }))).rejects.toThrow(TypeError);

    expect(await getSettings(db)).toBeUndefined();
    expect(await listAssetClasses(db, { includeArchived: true })).toEqual([]);
    expect(await listHoldings(db, { includeArchived: true })).toEqual([]);
    expect(await listValuations(db)).toEqual([]);
  });

  it('round-trips every record type without adding extra fields', async () => {
    const settings: AppSettings = {
      id: 'app',
      baseCurrency: BASE_CURRENCY,
      locale: DEFAULT_LOCALE,
      schemaVersion: 1,
    };
    const assetClass = makeAssetClass({ id: 'cls-rt' });
    const holding = makeHolding({
      id: 'hold-rt',
      assetClassId: 'cls-rt',
      note: 'Konto IKE',
      importBatchId: 'batch-1',
    });
    const valuation = makeValuation({
      id: 'val-rt',
      holdingId: 'hold-rt',
      amountMinor: 250050,
    });

    await putSettings(db, settings);
    await putAssetClass(db, assetClass);
    await putHolding(db, holding);
    await putValuation(db, valuation);

    const loadedSettings = await getSettings(db);
    const loadedClass = await getAssetClass(db, 'cls-rt');
    const loadedHolding = await getHolding(db, 'hold-rt');
    const [loadedValuation] = await listValuations(db, { holdingId: 'hold-rt' });

    expect(loadedSettings).toEqual(settings);
    expect(Object.keys(loadedSettings ?? {}).sort()).toEqual(Object.keys(settings).sort());

    expect(loadedClass).toEqual(assetClass);
    expect(Object.keys(loadedClass ?? {}).sort()).toEqual(Object.keys(assetClass).sort());

    expect(loadedHolding).toEqual(holding);
    expect(Object.keys(loadedHolding ?? {}).sort()).toEqual(Object.keys(holding).sort());

    expect(loadedValuation).toEqual(valuation);
    expect(Object.keys(loadedValuation ?? {}).sort()).toEqual(Object.keys(valuation).sort());
  });
});

// --- Budżet (T12) ---

function makeCategory(overrides: Partial<BudgetCategory> = {}): BudgetCategory {
  return {
    id: 'bcat-1',
    kind: 'expense',
    name: 'Wydatek A',
    order: 0,
    archived: false,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makePlanEntry(overrides: Partial<BudgetPlanEntry> = {}): BudgetPlanEntry {
  return {
    id: 'plan-1',
    categoryId: 'bcat-1',
    month: '2026-01',
    amountMinor: 10_000,
    currency: BASE_CURRENCY,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeTransaction(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: 'tx-1',
    date: '2026-01-15',
    kind: 'expense',
    categoryId: 'bcat-1',
    amountMinor: 1_000,
    currency: BASE_CURRENCY,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

describe('storage/repositories — holding with first valuation (T39)', () => {
  let db: CapitalDatabase;
  let dbName: string;

  beforeEach(async () => {
    const opened = await openTestDb();
    db = opened.db;
    dbName = opened.name;
  });

  afterEach(async () => {
    await closeAndDeleteDb(db, dbName);
  });

  it('writes the holding and its valuation together', async () => {
    const holding = makeHolding();
    const valuation = makeValuation({ holdingId: holding.id });

    await putHoldingWithValuation(db, holding, valuation);

    expect(await listHoldings(db)).toEqual([holding]);
    expect(await listValuations(db)).toEqual([valuation]);
  });

  it('writes nothing when the valuation cannot be stored', async () => {
    const broken = {
      ...makeValuation({ holdingId: 'hold-1' }),
      currency: () => 'PLN',
    } as unknown as Valuation;

    await expect(putHoldingWithValuation(db, makeHolding(), broken)).rejects.toThrow();

    expect(await listHoldings(db, { includeArchived: true })).toEqual([]);
    expect(await listValuations(db)).toEqual([]);
  });
});

describe('storage/repositories — budget', () => {
  let db: CapitalDatabase;
  let dbName: string;

  beforeEach(async () => {
    const handle = await openTestDb();
    db = handle.db;
    dbName = handle.name;
  });

  afterEach(async () => {
    await closeAndDeleteDb(db, dbName);
  });

  it('lists categories by kind (income, expense, savings), then order; archived only on request', async () => {
    await putBudgetCategory(db, makeCategory({ id: 's', kind: 'savings', name: 'Oszczędność A' }));
    await putBudgetCategory(
      db,
      makeCategory({ id: 'e2', kind: 'expense', name: 'Wydatek B', order: 1 }),
    );
    await putBudgetCategory(
      db,
      makeCategory({ id: 'e1', kind: 'expense', name: 'Wydatek C', order: 0 }),
    );
    await putBudgetCategory(
      db,
      makeCategory({ id: 'i', kind: 'income', name: 'Wpływ A', order: 5 }),
    );
    await putBudgetCategory(
      db,
      makeCategory({ id: 'arch', kind: 'income', name: 'Wpływ B', archived: true }),
    );

    expect((await listBudgetCategories(db)).map((c) => c.id)).toEqual(['i', 'e1', 'e2', 's']);
    expect((await listBudgetCategories(db, { includeArchived: true })).map((c) => c.id)).toEqual([
      'arch',
      'i',
      'e1',
      'e2',
      's',
    ]);
    expect(await getBudgetCategory(db, 'e2')).toEqual(
      makeCategory({ id: 'e2', kind: 'expense', name: 'Wydatek B', order: 1 }),
    );
  });

  it('gets a plan entry by (category, month)', async () => {
    const entry = makePlanEntry();
    await putPlanEntry(db, entry);

    expect(await getPlanEntry(db, 'bcat-1', '2026-01')).toEqual(entry);
    expect(await getPlanEntry(db, 'bcat-1', '2026-02')).toBeUndefined();
  });

  it('rejects a second plan entry for the same (category, month) with another id', async () => {
    await putPlanEntry(db, makePlanEntry({ id: 'plan-1' }));

    await expect(
      putPlanEntry(db, makePlanEntry({ id: 'plan-2', amountMinor: 1 })),
    ).rejects.toThrow();

    expect(await listPlanEntries(db)).toEqual([makePlanEntry({ id: 'plan-1' })]);
  });

  it('updates a plan entry in place when the id is the same', async () => {
    await putPlanEntry(db, makePlanEntry());
    await putPlanEntry(db, makePlanEntry({ amountMinor: 99 }));

    expect((await listPlanEntries(db)).map((e) => e.amountMinor)).toEqual([99]);
  });

  it('lists plan entries in an inclusive month range, sorted by month then category', async () => {
    await putPlanEntry(db, makePlanEntry({ id: 'p1', month: '2026-01' }));
    await putPlanEntry(db, makePlanEntry({ id: 'p2', month: '2026-02', categoryId: 'b' }));
    await putPlanEntry(db, makePlanEntry({ id: 'p3', month: '2026-02', categoryId: 'a' }));
    await putPlanEntry(db, makePlanEntry({ id: 'p4', month: '2026-03' }));
    await putPlanEntry(db, makePlanEntry({ id: 'p5', month: '2026-04' }));

    const range = await listPlanEntries(db, { fromMonth: '2026-02', toMonth: '2026-03' });
    expect(range.map((e) => e.id)).toEqual(['p3', 'p2', 'p4']);

    const forCategory = await listPlanEntries(db, { categoryId: 'bcat-1', fromMonth: '2026-03' });
    expect(forCategory.map((e) => e.id)).toEqual(['p4', 'p5']);
  });

  it('lists transactions in an inclusive date range, ordered by date, createdAt, id', async () => {
    await putTransaction(db, makeTransaction({ id: 'before', date: '2026-01-09' }));
    await putTransaction(db, makeTransaction({ id: 'z', date: '2026-01-10', createdAt: 'b' }));
    await putTransaction(db, makeTransaction({ id: 'y', date: '2026-01-10', createdAt: 'a' }));
    await putTransaction(db, makeTransaction({ id: 'x', date: '2026-01-10', createdAt: 'a' }));
    await putTransaction(db, makeTransaction({ id: 'end', date: '2026-01-20' }));
    await putTransaction(db, makeTransaction({ id: 'after', date: '2026-01-21' }));

    const result = await listTransactions(db, { from: '2026-01-10', to: '2026-01-20' });
    expect(result.map((t) => t.id)).toEqual(['x', 'y', 'z', 'end']);

    expect((await listTransactions(db, { to: '2026-01-09' })).map((t) => t.id)).toEqual(['before']);
    expect((await listTransactions(db)).map((t) => t.id)).toHaveLength(6);
  });

  it('lists only the transactions of one category, also within a date range', async () => {
    await putTransaction(db, makeTransaction({ id: 'a1', categoryId: 'a', date: '2026-01-01' }));
    await putTransaction(db, makeTransaction({ id: 'a2', categoryId: 'a', date: '2026-02-01' }));
    await putTransaction(db, makeTransaction({ id: 'b1', categoryId: 'b', date: '2026-01-01' }));

    expect((await listTransactions(db, { categoryId: 'a' })).map((t) => t.id)).toEqual([
      'a1',
      'a2',
    ]);
    expect(
      (await listTransactions(db, { categoryId: 'a', from: '2026-01-15' })).map((t) => t.id),
    ).toEqual(['a2']);
    expect(await getTransaction(db, 'b1')).toEqual(
      makeTransaction({ id: 'b1', categoryId: 'b', date: '2026-01-01' }),
    );
  });

  it('deletes a transaction and a plan entry, leaving the others', async () => {
    await putTransaction(db, makeTransaction({ id: 't1' }));
    await putTransaction(db, makeTransaction({ id: 't2' }));
    await putPlanEntry(db, makePlanEntry({ id: 'p1', month: '2026-01' }));
    await putPlanEntry(db, makePlanEntry({ id: 'p2', month: '2026-02' }));

    await deleteTransaction(db, 't1');
    await deletePlanEntry(db, 'p2');

    expect((await listTransactions(db)).map((t) => t.id)).toEqual(['t2']);
    expect((await listPlanEntries(db)).map((e) => e.id)).toEqual(['p1']);
  });

  it('rejects budget records with an empty id', async () => {
    await expect(putBudgetCategory(db, makeCategory({ id: ' ' }))).rejects.toThrow(TypeError);
    await expect(putPlanEntry(db, makePlanEntry({ id: '' }))).rejects.toThrow(TypeError);
    await expect(putTransaction(db, makeTransaction({ id: '' }))).rejects.toThrow(TypeError);
  });

  it('putBudgetCategories saves all records; an empty id rejects before anything is saved', async () => {
    await putBudgetCategories(db, [
      makeCategory({ id: 'c1', order: 1 }),
      makeCategory({ id: 'c2', name: 'Wydatek B', order: 0 }),
    ]);
    expect((await listBudgetCategories(db)).map((c) => c.id)).toEqual(['c2', 'c1']);

    await expect(
      putBudgetCategories(db, [
        makeCategory({ id: 'c3', name: 'Wydatek C' }),
        makeCategory({ id: '' }),
      ]),
    ).rejects.toThrow(TypeError);
    expect(await getBudgetCategory(db, 'c3')).toBeUndefined();
  });
});
