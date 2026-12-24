import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_ASSET_CLASSES } from '../domain';
import type { CapitalDatabase } from './db';
import { getSettings, listAssetClasses, putAssetClass } from './repositories';
import { ensureSeeded, type SeedDeps } from './seed';
import { closeAndDeleteDb, openTestDb } from './test-utils';

function makeDeps(prefix = 'id', timestamp = '2026-12-19T10:00:00.000Z'): SeedDeps {
  let seq = 0;
  return {
    now: () => timestamp,
    newId: () => {
      seq += 1;
      return `${prefix}-${seq}`;
    },
  };
}

describe('storage/seed', () => {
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

  it('seeds settings and 4 default asset classes on an empty database', async () => {
    const seeded = await ensureSeeded(db, makeDeps('seed', '2026-12-19T10:00:00.000Z'));

    expect(seeded).toBe(true);
    expect(await getSettings(db)).toEqual({
      id: 'app',
      baseCurrency: 'PLN',
      locale: 'pl-PL',
      schemaVersion: 3,
    });
    expect(await db.count('budgetCategories')).toBe(0);
    expect(await db.count('budgetPlanEntries')).toBe(0);
    expect(await db.count('transactions')).toBe(0);

    const classes = await listAssetClasses(db);
    expect(classes).toHaveLength(4);
    expect(classes).toEqual(
      DEFAULT_ASSET_CLASSES.map((def, index) => ({
        id: `seed-${index + 1}`,
        name: def.name,
        color: def.color,
        order: def.order,
        archived: false,
        createdAt: '2026-12-19T10:00:00.000Z',
        updatedAt: '2026-12-19T10:00:00.000Z',
      })),
    );
    expect(classes.map((c) => c.name)).toEqual(['Akcje', 'Obligacje', 'Krypto', 'Gotówka']);
    expect(classes.map((c) => c.order)).toEqual([0, 1, 2, 3]);
  });

  it('returns false on second call and keeps the existing 4 classes', async () => {
    const first = await ensureSeeded(db, makeDeps('first'));
    const second = await ensureSeeded(db, makeDeps('second'));

    expect(first).toBe(true);
    expect(second).toBe(false);

    const classes = await listAssetClasses(db, { includeArchived: true });
    expect(classes).toHaveLength(4);
    expect(classes.map((c) => c.id)).toEqual(['first-1', 'first-2', 'first-3', 'first-4']);
  });

  it('does not recreate an archived default class on subsequent ensureSeeded (D9)', async () => {
    await ensureSeeded(db, makeDeps('init'));
    const classes = await listAssetClasses(db);
    const cryptoClass = classes.find((c) => c.name === 'Krypto');
    expect(cryptoClass).toBeDefined();

    await putAssetClass(db, {
      ...cryptoClass!,
      archived: true,
      updatedAt: '2026-12-19T11:00:00.000Z',
    });

    const seededAgain = await ensureSeeded(db, makeDeps('retry'));
    expect(seededAgain).toBe(false);

    const allClasses = await listAssetClasses(db, { includeArchived: true });
    expect(allClasses).toHaveLength(4);
    expect(allClasses.find((c) => c.name === 'Krypto')?.archived).toBe(true);
  });

  it('handles two parallel ensureSeeded calls atomically with exactly one true and 4 classes', async () => {
    const results = await Promise.all([
      ensureSeeded(db, makeDeps('tab1')),
      ensureSeeded(db, makeDeps('tab2')),
    ]);

    expect(results.filter(Boolean)).toHaveLength(1);
    expect(results.filter((r) => !r)).toHaveLength(1);

    const classes = await listAssetClasses(db, { includeArchived: true });
    expect(classes).toHaveLength(4);
  });

  it('rolls back the entire transaction when newId throws mid-seed', async () => {
    let calls = 0;
    const failingDeps: SeedDeps = {
      now: () => '2026-12-19T10:00:00.000Z',
      newId: () => {
        calls += 1;
        if (calls === 3) {
          throw new Error('UUID generator failed');
        }
        return `partial-${calls}`;
      },
    };

    await expect(ensureSeeded(db, failingDeps)).rejects.toThrow('UUID generator failed');

    expect(await getSettings(db)).toBeUndefined();
    expect(await listAssetClasses(db, { includeArchived: true })).toEqual([]);
  });
});
