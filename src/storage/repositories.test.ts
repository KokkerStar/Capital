import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  BASE_CURRENCY,
  DEFAULT_LOCALE,
  type AppSettings,
  type AssetClass,
  type Holding,
  type Valuation,
} from '../domain';
import type { CapitalDatabase } from './db';
import {
  deleteValuation,
  getAssetClass,
  getHolding,
  getSettings,
  listAssetClasses,
  listHoldings,
  listValuations,
  putAssetClass,
  putHolding,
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
