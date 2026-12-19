import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ensureSeeded, listAssetClasses, listHoldings, type CapitalDatabase } from '../storage';
import { closeAndDeleteDb, openTestDb } from '../storage/test-utils';
import {
  createCapitalService,
  NotFoundError,
  type AppDeps,
  type CapitalService,
} from './capitalService';

function createDeterministicDeps(): AppDeps {
  let timeCounter = 0;
  let idCounter = 0;
  return {
    now: () => {
      timeCounter += 1;
      const sec = String(timeCounter).padStart(2, '0');
      return `2026-12-19T10:00:${sec}.000Z`;
    },
    newId: () => {
      idCounter += 1;
      return `id-${idCounter}`;
    },
  };
}

describe('capitalService', () => {
  let db: CapitalDatabase;
  let dbName: string;
  let deps: AppDeps;
  let service: CapitalService;

  beforeEach(async () => {
    const opened = await openTestDb();
    db = opened.db;
    dbName = opened.name;
    deps = createDeterministicDeps();
    await ensureSeeded(db, deps);
    service = createCapitalService(db, deps);
  });

  afterEach(async () => {
    await closeAndDeleteDb(db, dbName);
  });

  describe('assetClasses', () => {
    it('creates a normalized asset class with next order after seed', async () => {
      const result = await service.createAssetClass({ name: ' ETF ', color: '#123456' });

      expect(result.ok).toBe(true);
      if (!result.ok) return;

      expect(result.value).toEqual({
        id: 'id-5',
        name: 'ETF',
        color: '#123456',
        order: 4,
        archived: false,
        createdAt: '2026-12-19T10:00:02.000Z',
        updatedAt: '2026-12-19T10:00:02.000Z',
      });

      const all = await listAssetClasses(db, { includeArchived: true });
      expect(all).toHaveLength(5);
      expect(all[4]).toEqual(result.value);
    });

    it('assigns order 0 when no asset classes exist', async () => {
      const empty = await openTestDb();
      try {
        const emptyService = createCapitalService(empty.db, createDeterministicDeps());
        const result = await emptyService.createAssetClass({ name: 'Pierwsza', color: '#abcdef' });

        expect(result.ok).toBe(true);
        if (!result.ok) return;
        expect(result.value.order).toBe(0);
      } finally {
        await closeAndDeleteDb(empty.db, empty.name);
      }
    });

    it('rejects invalid asset class input and writes nothing', async () => {
      const result = await service.createAssetClass({ name: '', color: 'x' });

      expect(result.ok).toBe(false);
      if (result.ok) return;

      expect(result.error).toEqual([
        { field: 'name', code: 'required' },
        { field: 'color', code: 'invalidColor' },
      ]);

      const classes = await service.listAssetClasses({ includeArchived: true });
      expect(classes).toHaveLength(4);
    });

    it('updates an existing asset class preserving id, createdAt, and order', async () => {
      const [first] = await service.listAssetClasses();
      expect(first).toBeDefined();
      if (!first) return;

      const result = await service.updateAssetClass(first.id, {
        name: ' Akcje globalne ',
        color: '#ff00aa',
      });

      expect(result.ok).toBe(true);
      if (!result.ok) return;

      expect(result.value).toEqual({
        ...first,
        name: 'Akcje globalne',
        color: '#ff00aa',
        updatedAt: '2026-12-19T10:00:02.000Z',
      });
      expect(result.value.id).toBe(first.id);
      expect(result.value.createdAt).toBe(first.createdAt);
      expect(result.value.order).toBe(first.order);
      expect(result.value.updatedAt).not.toBe(first.createdAt);
    });

    it('throws NotFoundError when updating a non-existent asset class', async () => {
      await expect(
        service.updateAssetClass('nie-ma', { name: 'Test', color: '#123456' }),
      ).rejects.toThrow(NotFoundError);
    });

    it('archives and restores an asset class without modifying its holdings', async () => {
      const [first] = await service.listAssetClasses();
      expect(first).toBeDefined();
      if (!first) return;

      const holdingRes = await service.createHolding({
        assetClassId: first.id,
        name: 'ETF World',
      });
      expect(holdingRes.ok).toBe(true);

      const archived = await service.setAssetClassArchived(first.id, true);
      expect(archived.archived).toBe(true);
      expect(archived.updatedAt).not.toBe(first.updatedAt);

      const active = await service.listAssetClasses();
      expect(active.find((c) => c.id === first.id)).toBeUndefined();

      const all = await service.listAssetClasses({ includeArchived: true });
      expect(all.find((c) => c.id === first.id)?.archived).toBe(true);

      const holdingsAfterArchive = await listHoldings(db, { assetClassId: first.id });
      expect(holdingsAfterArchive).toHaveLength(1);
      expect(holdingsAfterArchive[0]?.archived).toBe(false);

      const restored = await service.setAssetClassArchived(first.id, false);
      expect(restored.archived).toBe(false);
      expect((await service.listAssetClasses()).find((c) => c.id === first.id)).toBeDefined();
    });

    it('throws NotFoundError when archiving a non-existent asset class', async () => {
      await expect(service.setAssetClassArchived('nie-ma', true)).rejects.toThrow(NotFoundError);
    });

    it('computes next order including archived asset classes', async () => {
      const classes = await service.listAssetClasses();
      const last = classes[classes.length - 1];
      expect(last).toBeDefined();
      if (!last) return;

      await service.setAssetClassArchived(last.id, true);
      const created = await service.createAssetClass({ name: 'Surowce', color: '#112233' });
      expect(created.ok).toBe(true);
      if (!created.ok) return;
      expect(created.value.order).toBe(last.order + 1);
    });
  });

  describe('holdings', () => {
    it('creates holdings with sequential order starting at 0 and PLN currency', async () => {
      const [assetClass] = await service.listAssetClasses();
      expect(assetClass).toBeDefined();
      if (!assetClass) return;

      const first = await service.createHolding({
        assetClassId: assetClass.id,
        name: ' Pozycja 1 ',
        note: ' Notatka ',
      });
      const second = await service.createHolding({
        assetClassId: assetClass.id,
        name: 'Pozycja 2',
      });

      expect(first.ok).toBe(true);
      expect(second.ok).toBe(true);
      if (!first.ok || !second.ok) return;

      expect(first.value.order).toBe(0);
      expect(first.value.currency).toBe('PLN');
      expect(first.value.name).toBe('Pozycja 1');
      expect(first.value.note).toBe('Notatka');
      expect(first.value.archived).toBe(false);
      expect(second.value.order).toBe(1);
      expect(second.value.currency).toBe('PLN');
    });

    it('rejects creating a holding in an archived or non-existent asset class', async () => {
      const [assetClass] = await service.listAssetClasses();
      expect(assetClass).toBeDefined();
      if (!assetClass) return;

      await service.setAssetClassArchived(assetClass.id, true);

      const inArchived = await service.createHolding({
        assetClassId: assetClass.id,
        name: 'Pozycja',
      });
      expect(inArchived).toEqual({
        ok: false,
        error: [{ field: 'assetClassId', code: 'required' }],
      });

      const inMissing = await service.createHolding({
        assetClassId: 'nie-istnieje',
        name: 'Pozycja',
      });
      expect(inMissing).toEqual({
        ok: false,
        error: [{ field: 'assetClassId', code: 'required' }],
      });

      expect(await listHoldings(db, { includeArchived: true })).toHaveLength(0);
    });

    it('normalizes whitespace-only note to undefined', async () => {
      const [assetClass] = await service.listAssetClasses();
      expect(assetClass).toBeDefined();
      if (!assetClass) return;

      const result = await service.createHolding({
        assetClassId: assetClass.id,
        name: 'Gotówka w banku',
        note: '   ',
      });

      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.value.note).toBeUndefined();
    });

    it('updates a holding and allows moving it to another active class keeping order', async () => {
      const classes = await service.listAssetClasses();
      const firstClass = classes[0];
      const secondClass = classes[1];
      expect(firstClass).toBeDefined();
      expect(secondClass).toBeDefined();
      if (!firstClass || !secondClass) return;

      const created = await service.createHolding({
        assetClassId: firstClass.id,
        name: 'Stara nazwa',
        note: 'Stara notatka',
      });
      expect(created.ok).toBe(true);
      if (!created.ok) return;

      const updated = await service.updateHolding(created.value.id, {
        assetClassId: secondClass.id,
        name: ' Nowa nazwa ',
        note: '  ',
      });

      expect(updated.ok).toBe(true);
      if (!updated.ok) return;

      expect(updated.value.id).toBe(created.value.id);
      expect(updated.value.createdAt).toBe(created.value.createdAt);
      expect(updated.value.order).toBe(created.value.order);
      expect(updated.value.assetClassId).toBe(secondClass.id);
      expect(updated.value.name).toBe('Nowa nazwa');
      expect(updated.value.note).toBeUndefined();
      expect(updated.value.updatedAt).not.toBe(created.value.updatedAt);
    });

    it('throws NotFoundError when updating or archiving a non-existent holding', async () => {
      const [assetClass] = await service.listAssetClasses();
      expect(assetClass).toBeDefined();
      if (!assetClass) return;

      await expect(
        service.updateHolding('nie-ma', { assetClassId: assetClass.id, name: 'Test' }),
      ).rejects.toThrow(NotFoundError);
      await expect(service.setHoldingArchived('nie-ma', true)).rejects.toThrow(NotFoundError);
    });

    it('archives a holding so it disappears from default list but stays with includeArchived', async () => {
      const [assetClass] = await service.listAssetClasses();
      expect(assetClass).toBeDefined();
      if (!assetClass) return;

      const created = await service.createHolding({
        assetClassId: assetClass.id,
        name: 'Konto',
      });
      expect(created.ok).toBe(true);
      if (!created.ok) return;

      const archived = await service.setHoldingArchived(created.value.id, true);
      expect(archived.archived).toBe(true);

      expect(await service.listHoldings()).toHaveLength(0);
      const withArchived = await service.listHoldings({ includeArchived: true });
      expect(withArchived).toHaveLength(1);
      expect(withArchived[0]?.archived).toBe(true);
    });
  });
});
