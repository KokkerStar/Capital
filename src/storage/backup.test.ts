import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { BACKUP_SCHEMA_VERSION, type Valuation } from '../domain';
import { makeSyntheticBackupData } from '../domain/backup/test-fixtures';
import { exportAll, replaceAll } from './backup';
import { SCHEMA_VERSION, type CapitalDatabase } from './db';
import { putAssetClass, putHolding, putValuation } from './repositories';
import { ensureSeeded } from './seed';
import { closeAndDeleteDb, openTestDb } from './test-utils';

describe('storage backup (exportAll / replaceAll)', () => {
  const opened: Array<{ db: CapitalDatabase; name: string }> = [];

  afterEach(async () => {
    while (opened.length > 0) {
      const entry = opened.pop()!;
      await closeAndDeleteDb(entry.db, entry.name);
    }
  });

  async function setupDb(): Promise<CapitalDatabase> {
    const entry = await openTestDb();
    opened.push(entry);
    return entry.db;
  }

  it('keeps SCHEMA_VERSION equal to BACKUP_SCHEMA_VERSION', () => {
    expect(SCHEMA_VERSION).toBe(BACKUP_SCHEMA_VERSION);
  });

  it('exportAll returns all 4 stores after seed + custom records including archived', async () => {
    const db = await setupDb();
    await ensureSeeded(db, {
      now: () => '2026-01-01T00:00:00.000Z',
      newId: (() => {
        let i = 0;
        return () => `seed-${++i}`;
      })(),
    });

    await putAssetClass(db, {
      id: 'archived-class',
      name: 'Archiwalna',
      color: '#112233',
      order: 99,
      archived: true,
      createdAt: '2026-01-02T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
    });
    await putHolding(db, {
      id: 'archived-holding',
      assetClassId: 'archived-class',
      name: 'Stara pozycja',
      currency: 'PLN',
      note: 'Notatka',
      order: 0,
      archived: true,
      createdAt: '2026-01-02T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
    });
    await putValuation(db, {
      id: 'val-archived',
      holdingId: 'archived-holding',
      date: '2026-01-03',
      amountMinor: 12_345,
      currency: 'PLN',
      createdAt: '2026-01-03T00:00:00.000Z',
      updatedAt: '2026-01-03T00:00:00.000Z',
    });

    const exported = await exportAll(db);

    expect(exported.settings.id).toBe('app');
    expect(exported.assetClasses.some((c) => c.id === 'archived-class' && c.archived)).toBe(true);
    expect(exported.holdings.some((h) => h.id === 'archived-holding' && h.archived)).toBe(true);
    expect(exported.valuations.some((v) => v.id === 'val-archived')).toBe(true);
  });

  it('replaceAll replaces all existing data and removes old records', async () => {
    const db = await setupDb();
    await ensureSeeded(db, {
      now: () => '2026-01-01T00:00:00.000Z',
      newId: (() => {
        let i = 0;
        return () => `old-${++i}`;
      })(),
    });

    const incoming = makeSyntheticBackupData();
    await replaceAll(db, incoming);

    const exported = await exportAll(db);
    expect(exported.settings).toEqual(incoming.settings);
    expect(exported.assetClasses).toEqual(incoming.assetClasses);
    expect(exported.holdings).toEqual(incoming.holdings);
    expect(exported.valuations).toEqual(incoming.valuations);
  });

  it('replaceAll aborts atomically when a record at the end of valuations is missing id', async () => {
    const db = await setupDb();
    await ensureSeeded(db, {
      now: () => '2026-01-01T00:00:00.000Z',
      newId: (() => {
        let i = 0;
        return () => `before-${++i}`;
      })(),
    });
    const before = await exportAll(db);

    const broken = makeSyntheticBackupData();
    const badValuation = {
      holdingId: 'holding-1',
      date: '2026-03-01',
      amountMinor: 1000,
      currency: 'PLN',
      createdAt: '2026-03-01T00:00:00.000Z',
      updatedAt: '2026-03-01T00:00:00.000Z',
    } as unknown as Valuation;
    broken.valuations.push(badValuation);

    await expect(replaceAll(db, broken)).rejects.toThrow();

    const after = await exportAll(db);
    expect(after).toEqual(before);
  });
});
