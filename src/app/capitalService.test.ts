import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  buildTransactionImport,
  latestValuation,
  parseBackup,
  serializeBackup,
  suggestCategoryResolutions,
  type RawSheet,
  type TransactionImportReport,
} from '../domain';
import { makeSyntheticBackupData } from '../domain/backup/test-fixtures';
import {
  ensureSeeded,
  listAssetClasses,
  listHoldings,
  listValuations,
  putValuation,
  type CapitalDatabase,
} from '../storage';
import { closeAndDeleteDb, openTestDb } from '../storage/test-utils';
import {
  createCapitalService,
  NotFoundError,
  type AppDeps,
  type CapitalService,
  type TransactionImportCommit,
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
    today: () => '2026-12-19',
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

  describe('holding with first valuation (T39)', () => {
    async function firstClassId(): Promise<string> {
      return (await service.listAssetClasses())[0]!.id;
    }

    it.each([125_050, 0, -30_000])('saves %i as a valuation dated today', async (amountMinor) => {
      const result = await service.createHolding({
        assetClassId: await firstClassId(),
        name: 'Lokata',
        initialAmountMinor: amountMinor,
      });

      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.value).not.toHaveProperty('initialAmountMinor');
      expect(await listHoldings(db)).toEqual([result.value]);
      const valuations = await listValuations(db);
      expect(valuations).toHaveLength(1);
      expect(valuations[0]).toMatchObject({
        holdingId: result.value.id,
        date: '2026-12-19',
        amountMinor,
        currency: 'PLN',
        createdAt: result.value.createdAt,
      });
      expect(valuations[0]!.id).not.toBe(result.value.id);
    });

    it('creates no valuation without an amount', async () => {
      const result = await service.createHolding({
        assetClassId: await firstClassId(),
        name: 'Lokata',
      });

      expect(result.ok).toBe(true);
      expect(await listValuations(db)).toEqual([]);
    });

    it('reports name and amount issues together and writes nothing', async () => {
      const result = await service.createHolding({
        assetClassId: await firstClassId(),
        name: ' ',
        initialAmountMinor: 1.5,
      });

      expect(result).toEqual({
        ok: false,
        error: [
          { field: 'name', code: 'required' },
          { field: 'amountMinor', code: 'invalidAmount' },
        ],
      });
      expect(await listHoldings(db, { includeArchived: true })).toEqual([]);
      expect(await listValuations(db)).toEqual([]);
    });
  });

  describe('valuations', () => {
    async function createActiveHolding(name = 'Konto'): Promise<{
      assetClassId: string;
      holdingId: string;
    }> {
      const [assetClass] = await service.listAssetClasses();
      if (!assetClass) {
        throw new Error('Expected seeded asset class');
      }
      const created = await service.createHolding({
        assetClassId: assetClass.id,
        name,
      });
      if (!created.ok) {
        throw new Error('Expected holding creation to succeed');
      }
      return { assetClassId: assetClass.id, holdingId: created.value.id };
    }

    it('adds a valuation with holding currency and matching timestamps', async () => {
      const { holdingId } = await createActiveHolding();

      const result = await service.addValuation(holdingId, {
        date: '2026-12-19',
        amountMinor: 150000,
      });

      expect(result.ok).toBe(true);
      if (!result.ok) return;

      expect(result.value.holdingId).toBe(holdingId);
      expect(result.value.currency).toBe('PLN');
      expect(result.value.date).toBe('2026-12-19');
      expect(result.value.amountMinor).toBe(150000);
      expect(result.value.createdAt).toBe(result.value.updatedAt);

      const stored = await service.listValuations({ holdingId });
      expect(stored).toEqual([result.value]);
    });

    it('rejects a future date and writes nothing', async () => {
      const { holdingId } = await createActiveHolding();

      const result = await service.addValuation(holdingId, {
        date: '2026-12-20',
        amountMinor: 150000,
      });

      expect(result).toEqual({
        ok: false,
        error: [{ field: 'date', code: 'futureDate' }],
      });
      expect(await listValuations(db, { holdingId })).toHaveLength(0);
    });

    it('collects invalidAmount and futureDate issues together', async () => {
      const { holdingId } = await createActiveHolding();

      const result = await service.addValuation(holdingId, {
        date: '2026-12-20',
        amountMinor: 12.5,
      });

      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.error).toEqual(
        expect.arrayContaining([
          { field: 'amountMinor', code: 'invalidAmount' },
          { field: 'date', code: 'futureDate' },
        ]),
      );
      expect(await listValuations(db, { holdingId })).toHaveLength(0);
    });

    it('allows negative valuation amounts (D6)', async () => {
      const { holdingId } = await createActiveHolding();

      const result = await service.addValuation(holdingId, {
        date: '2026-12-19',
        amountMinor: -20000,
      });

      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.value.amountMinor).toBe(-20000);
    });

    it('rejects adding a valuation to an archived holding or a holding in an archived class', async () => {
      const { holdingId: archivedHoldingId } = await createActiveHolding('Zarchiwizowana');
      await service.setHoldingArchived(archivedHoldingId, true);

      const resArchivedHolding = await service.addValuation(archivedHoldingId, {
        date: '2026-12-19',
        amountMinor: 10000,
      });
      expect(resArchivedHolding).toEqual({
        ok: false,
        error: [{ field: 'holdingId', code: 'required' }],
      });

      const { assetClassId, holdingId: inArchivedClassId } = await createActiveHolding('W klasie');
      await service.setAssetClassArchived(assetClassId, true);

      const resArchivedClass = await service.addValuation(inArchivedClassId, {
        date: '2026-12-19',
        amountMinor: 10000,
      });
      expect(resArchivedClass).toEqual({
        ok: false,
        error: [{ field: 'holdingId', code: 'required' }],
      });
    });

    it('throws NotFoundError when adding a valuation for a non-existent holding', async () => {
      await expect(
        service.addValuation('nie-ma', { date: '2026-12-19', amountMinor: 10000 }),
      ).rejects.toThrow(NotFoundError);
    });

    it('updates an existing valuation preserving id, holdingId, currency, createdAt, importBatchId', async () => {
      const { holdingId } = await createActiveHolding();

      const seededRecord = {
        id: 'val-imported',
        holdingId,
        date: '2026-12-10',
        amountMinor: 100000,
        currency: 'PLN',
        createdAt: '2026-12-10T08:00:00.000Z',
        updatedAt: '2026-12-10T08:00:00.000Z',
        importBatchId: 'batch-1',
      };
      await putValuation(db, seededRecord);

      const result = await service.updateValuation('val-imported', {
        date: '2026-12-15',
        amountMinor: 125000,
      });

      expect(result.ok).toBe(true);
      if (!result.ok) return;

      expect(result.value.id).toBe('val-imported');
      expect(result.value.holdingId).toBe(holdingId);
      expect(result.value.currency).toBe('PLN');
      expect(result.value.createdAt).toBe('2026-12-10T08:00:00.000Z');
      expect(result.value.importBatchId).toBe('batch-1');
      expect(result.value.date).toBe('2026-12-15');
      expect(result.value.amountMinor).toBe(125000);
      expect(result.value.updatedAt).not.toBe(seededRecord.updatedAt);
    });

    it('rejects updating a valuation with a future date', async () => {
      const { holdingId } = await createActiveHolding();
      const added = await service.addValuation(holdingId, {
        date: '2026-12-10',
        amountMinor: 100000,
      });
      expect(added.ok).toBe(true);
      if (!added.ok) return;

      const updated = await service.updateValuation(added.value.id, {
        date: '2026-12-20',
        amountMinor: 100000,
      });
      expect(updated).toEqual({
        ok: false,
        error: [{ field: 'date', code: 'futureDate' }],
      });
    });

    it('throws NotFoundError when updating or deleting a non-existent valuation', async () => {
      await expect(
        service.updateValuation('nie-ma', { date: '2026-12-19', amountMinor: 1000 }),
      ).rejects.toThrow(NotFoundError);
      await expect(service.deleteValuation('nie-ma')).rejects.toThrow(NotFoundError);
    });

    it('deletes a valuation permanently without affecting others', async () => {
      const { holdingId } = await createActiveHolding();
      const v1 = await service.addValuation(holdingId, {
        date: '2026-12-01',
        amountMinor: 100000,
      });
      const v2 = await service.addValuation(holdingId, {
        date: '2026-12-10',
        amountMinor: 120000,
      });
      expect(v1.ok && v2.ok).toBe(true);
      if (!v1.ok || !v2.ok) return;

      await service.deleteValuation(v2.value.id);

      const remaining = await service.listValuations({ holdingId });
      expect(remaining).toEqual([v1.value]);
    });

    it('uses today independently from UTC now (Review Focus 1)', async () => {
      const { holdingId } = await createActiveHolding();
      const tzService = createCapitalService(db, {
        now: () => '2026-12-19T23:30:00.000Z',
        newId: () => 'id-tz-1',
        today: () => '2026-12-20',
      });

      const result = await tzService.addValuation(holdingId, {
        date: '2026-12-20',
        amountMinor: 50000,
      });
      expect(result.ok).toBe(true);
    });

    it('allows multiple valuations on the same day with latestValuation picking newest createdAt (Review Focus 2)', async () => {
      const { holdingId } = await createActiveHolding();
      const first = await service.addValuation(holdingId, {
        date: '2026-12-19',
        amountMinor: 100000,
      });
      const second = await service.addValuation(holdingId, {
        date: '2026-12-19',
        amountMinor: 150000,
      });
      expect(first.ok && second.ok).toBe(true);
      if (!first.ok || !second.ok) return;

      expect(second.value.createdAt > first.value.createdAt).toBe(true);

      const listed = await service.listValuations({ holdingId });
      expect(listed).toHaveLength(2);
      expect(latestValuation(listed, holdingId)).toEqual(second.value);
    });
  });

  describe('settings', () => {
    it('returns seeded settings with PLN baseCurrency', async () => {
      const settings = await service.getSettings();
      expect(settings.baseCurrency).toBe('PLN');
    });

    it('throws Error when settings record is missing', async () => {
      const empty = await openTestDb();
      try {
        const emptyService = createCapitalService(empty.db, createDeterministicDeps());
        await expect(emptyService.getSettings()).rejects.toThrow(Error);
      } finally {
        await closeAndDeleteDb(empty.db, empty.name);
      }
    });
  });

  describe('backup', () => {
    it('exportBackup uses fixed now and today and produces parseable JSON', async () => {
      const fixedNow = '2026-12-20T09:30:00.000Z';
      const fixedToday = '2026-12-20';
      const fixedService = createCapitalService(db, {
        now: () => fixedNow,
        newId: () => 'unused',
        today: () => fixedToday,
      });

      const { fileName, json } = await fixedService.exportBackup();
      expect(fileName).toBe('capital-backup-2026-12-20.json');

      const parsed = parseBackup(json);
      expect(parsed.ok).toBe(true);
      if (parsed.ok) {
        expect(parsed.value.exportedAt).toBe(fixedNow);
        expect(parsed.value.data.assetClasses.length).toBeGreaterThan(0);
      }
    });

    it('previewImport returns incoming and current counts without mutating db', async () => {
      const beforeClasses = await service.listAssetClasses({ includeArchived: true });
      const synthetic = makeSyntheticBackupData();
      const text = serializeBackup(synthetic, '2026-12-20T10:00:00.000Z');

      const preview = await service.previewImport(text);
      expect(preview.ok).toBe(true);
      if (preview.ok) {
        expect(preview.value.incoming).toEqual({
          assetClasses: 2,
          holdings: 3,
          valuations: 4,
          budgetCategories: 2,
          budgetPlanEntries: 2,
          transactions: 3,
          importBatches: 1,
        });
        expect(preview.value.current).toEqual({
          assetClasses: beforeClasses.length,
          holdings: 0,
          valuations: 0,
          budgetCategories: 0,
          budgetPlanEntries: 0,
          transactions: 0,
          importBatches: 0,
        });
      }

      const afterClasses = await service.listAssetClasses({ includeArchived: true });
      expect(afterClasses).toEqual(beforeClasses);
    });

    it('previewImport returns err on invalid text without mutating db', async () => {
      const beforeClasses = await service.listAssetClasses({ includeArchived: true });

      const preview = await service.previewImport('nie json');
      expect(preview.ok).toBe(false);
      if (!preview.ok) {
        expect(preview.error).toEqual([{ path: '', code: 'invalidJson' }]);
      }

      const afterClasses = await service.listAssetClasses({ includeArchived: true });
      expect(afterClasses).toEqual(beforeClasses);
    });

    it('round-trips backup from database A into database B with identical data', async () => {
      const [cls] = await service.listAssetClasses();
      const holdingRes = await service.createHolding({
        assetClassId: cls!.id,
        name: 'Pozycja testowa',
        note: 'Notatka',
      });
      expect(holdingRes.ok).toBe(true);
      if (!holdingRes.ok) return;
      await service.addValuation(holdingRes.value.id, { date: '2026-12-19', amountMinor: 250_000 });

      const exportedA = await service.exportBackup();
      const parsedA = parseBackup(exportedA.json);
      expect(parsedA.ok).toBe(true);
      if (!parsedA.ok) return;

      const dbB = await openTestDb();
      try {
        await ensureSeeded(dbB.db, createDeterministicDeps());
        const serviceB = createCapitalService(dbB.db, createDeterministicDeps());

        await serviceB.importBackup(parsedA.value);

        const exportedB = await serviceB.exportBackup();
        const parsedB = parseBackup(exportedB.json);
        expect(parsedB.ok).toBe(true);
        if (!parsedB.ok) return;

        expect(parsedB.value.data).toEqual(parsedA.value.data);
      } finally {
        await closeAndDeleteDb(dbB.db, dbB.name);
      }
    });

    it('round-trips budget data and settings.budget from database A into database B', async () => {
      const synthetic = makeSyntheticBackupData();
      const seededFile = parseBackup(serializeBackup(synthetic, '2026-12-20T10:00:00.000Z'));
      expect(seededFile.ok).toBe(true);
      if (!seededFile.ok) return;
      await service.importBackup(seededFile.value);

      const exportedA = await service.exportBackup();
      const parsedA = parseBackup(exportedA.json);
      expect(parsedA.ok).toBe(true);
      if (!parsedA.ok) return;
      expect(parsedA.value.data).toEqual(synthetic);

      const dbB = await openTestDb();
      try {
        await ensureSeeded(dbB.db, createDeterministicDeps());
        const serviceB = createCapitalService(dbB.db, createDeterministicDeps());

        await serviceB.importBackup(parsedA.value);

        const parsedB = parseBackup((await serviceB.exportBackup()).json);
        expect(parsedB.ok).toBe(true);
        if (!parsedB.ok) return;
        expect(parsedB.value.data).toEqual(parsedA.value.data);
        expect(parsedB.value.data.transactions).toHaveLength(synthetic.transactions.length);
      } finally {
        await closeAndDeleteDb(dbB.db, dbB.name);
      }
    });
  });

  describe('budget categories', () => {
    it('assigns order per kind: 0, 1 in expense and 0 in income', async () => {
      const a = await service.createBudgetCategory({ kind: 'expense', name: ' Wydatek A ' });
      const b = await service.createBudgetCategory({ kind: 'expense', name: 'Wydatek B' });
      const c = await service.createBudgetCategory({ kind: 'income', name: 'Wpływ A' });

      expect(a.ok && b.ok && c.ok).toBe(true);
      if (!a.ok || !b.ok || !c.ok) return;
      expect(a.value).toMatchObject({
        name: 'Wydatek A',
        kind: 'expense',
        order: 0,
        archived: false,
      });
      expect(a.value.createdAt).toBe(a.value.updatedAt);
      expect(b.value.order).toBe(1);
      expect(c.value.order).toBe(0);
    });

    it('rejects a duplicate name in the same kind (other case) and accepts it in another kind', async () => {
      await service.createBudgetCategory({ kind: 'expense', name: 'Wydatek B' });

      const duplicate = await service.createBudgetCategory({ kind: 'expense', name: 'wydatek b' });
      expect(duplicate).toEqual({ ok: false, error: [{ field: 'name', code: 'duplicateName' }] });
      expect(await service.listBudgetCategories({ includeArchived: true })).toHaveLength(1);

      const otherKind = await service.createBudgetCategory({ kind: 'savings', name: 'Wydatek B' });
      expect(otherKind.ok).toBe(true);
    });

    it('returns validation errors for an empty name', async () => {
      const result = await service.createBudgetCategory({ kind: 'income', name: '  ' });
      expect(result).toEqual({ ok: false, error: [{ field: 'name', code: 'required' }] });
    });

    it('renames keeping kind and createdAt, bumping updatedAt; unknown id throws NotFoundError', async () => {
      const created = await service.createBudgetCategory({ kind: 'expense', name: 'Wydatek A' });
      await service.createBudgetCategory({ kind: 'expense', name: 'Wydatek C' });
      if (!created.ok) throw new Error('setup');

      const renamed = await service.renameBudgetCategory(created.value.id, ' Wydatek B ');
      expect(renamed.ok).toBe(true);
      if (renamed.ok) {
        expect(renamed.value.name).toBe('Wydatek B');
        expect(renamed.value.kind).toBe('expense');
        expect(renamed.value.createdAt).toBe(created.value.createdAt);
        expect(renamed.value.updatedAt > created.value.updatedAt).toBe(true);
      }

      const sameName = await service.renameBudgetCategory(created.value.id, 'wydatek b');
      expect(sameName.ok).toBe(true);
      const taken = await service.renameBudgetCategory(created.value.id, 'Wydatek C');
      expect(taken).toEqual({ ok: false, error: [{ field: 'name', code: 'duplicateName' }] });

      await expect(service.renameBudgetCategory('missing', 'X')).rejects.toBeInstanceOf(
        NotFoundError,
      );
    });

    it('refuses to restore a category whose name is taken by an active one of the same kind', async () => {
      const old = await service.createBudgetCategory({ kind: 'expense', name: 'Wydatek B' });
      if (!old.ok) throw new Error('setup');
      const archived = await service.setBudgetCategoryArchived(old.value.id, true);
      expect(archived.ok).toBe(true);
      await service.createBudgetCategory({ kind: 'expense', name: 'Wydatek B' });

      const restored = await service.setBudgetCategoryArchived(old.value.id, false);
      expect(restored).toEqual({ ok: false, error: [{ field: 'name', code: 'duplicateName' }] });
      const all = await service.listBudgetCategories({ includeArchived: true });
      expect(all.find((c) => c.id === old.value.id)?.archived).toBe(true);
    });

    it('moves a category by swapping order with its active neighbour; edges and archived are skipped', async () => {
      const ids: string[] = [];
      for (const name of ['Wydatek A', 'Wydatek B', 'Wydatek C', 'Wydatek D']) {
        const r = await service.createBudgetCategory({ kind: 'expense', name });
        if (!r.ok) throw new Error('setup');
        ids.push(r.value.id);
      }
      await service.setBudgetCategoryArchived(ids[2]!, true);
      const names = async (): Promise<string[]> =>
        (await service.listBudgetCategories()).map((c) => c.name);

      expect(await names()).toEqual(['Wydatek A', 'Wydatek B', 'Wydatek D']);

      await service.moveBudgetCategory(ids[1]!, 'up');
      expect(await names()).toEqual(['Wydatek B', 'Wydatek A', 'Wydatek D']);

      await service.moveBudgetCategory(ids[3]!, 'up');
      expect(await names()).toEqual(['Wydatek B', 'Wydatek D', 'Wydatek A']);

      await service.moveBudgetCategory(ids[0]!, 'down');
      await service.moveBudgetCategory(ids[1]!, 'up');
      expect(await names()).toEqual(['Wydatek B', 'Wydatek D', 'Wydatek A']);

      const archivedC = (await service.listBudgetCategories({ includeArchived: true })).find(
        (c) => c.id === ids[2],
      );
      expect(archivedC?.order).toBe(2);
    });

    it('normalizes equal orders before swapping', async () => {
      const a = await service.createBudgetCategory({ kind: 'income', name: 'Wpływ A' });
      const b = await service.createBudgetCategory({ kind: 'income', name: 'Wpływ B' });
      if (!a.ok || !b.ok) throw new Error('setup');
      const { putBudgetCategory } = await import('../storage');
      await putBudgetCategory(db, { ...b.value, order: 0 });

      await service.moveBudgetCategory(b.value.id, 'up');
      expect((await service.listBudgetCategories()).map((c) => [c.name, c.order])).toEqual([
        ['Wpływ B', 0],
        ['Wpływ A', 1],
      ]);
    });
  });

  describe('budget settings', () => {
    it('returns defaults from today without saving them', async () => {
      const futureService = createCapitalService(db, { ...deps, today: () => '2027-03-05' });

      expect(await futureService.getBudgetSettings()).toEqual({
        budgetStartYear: 2027,
        lateIncomeShift: { enabled: false, fromDay: 25 },
        savingsRateMode: 'allocated',
      });
      expect((await service.getSettings()).budget).toBeUndefined();
    });

    it('reaches back to the oldest data by default, but keeps a saved start year', async () => {
      const futureService = createCapitalService(db, { ...deps, today: () => '2027-01-01' });
      const category = await service.createBudgetCategory({ kind: 'expense', name: 'Wydatek A' });
      if (!category.ok) throw new Error('setup');
      const categoryId = category.value.id;

      await service.addTransaction({
        date: '2026-12-10',
        kind: 'expense',
        categoryId,
        amountMinor: 100,
      });
      expect((await futureService.getBudgetSettings()).budgetStartYear).toBe(2026);
      await service.setPlanAmount(categoryId, '2025-03', 100);
      const defaults = await futureService.getBudgetSettings();
      expect(defaults.budgetStartYear).toBe(2025);

      await service.updateBudgetSettings({ ...defaults, budgetStartYear: 2027 });
      expect((await futureService.getBudgetSettings()).budgetStartYear).toBe(2027);
      expect(await service.listTransactions()).toHaveLength(1);
      expect(await service.listPlanEntries({ year: 2025 })).toHaveLength(1);
    });

    it('saves valid settings and rejects fromDay 0 without saving', async () => {
      const input = {
        budgetStartYear: 2025,
        lateIncomeShift: { enabled: true, fromDay: 26 },
        savingsRateMode: 'notSpent' as const,
      };
      expect(await service.updateBudgetSettings(input)).toEqual({ ok: true, value: input });
      expect(await service.getBudgetSettings()).toEqual(input);

      const invalid = await service.updateBudgetSettings({
        ...input,
        lateIncomeShift: { enabled: true, fromDay: 0 },
      });
      expect(invalid).toEqual({ ok: false, error: [{ field: 'fromDay', code: 'outOfRange' }] });
      expect(await service.getBudgetSettings()).toEqual(input);
      expect((await service.getSettings()).baseCurrency).toBe('PLN');
    });
  });

  describe('budget plan', () => {
    async function category(kind: 'income' | 'expense' = 'expense', name = 'Wydatek B') {
      const r = await service.createBudgetCategory({ kind, name });
      if (!r.ok) throw new Error('setup');
      return r.value;
    }

    it('creates a plan entry and lists it for its year', async () => {
      const cat = await category();
      const result = await service.setPlanAmount(cat.id, '2026-01', 500_000);

      expect(result.ok).toBe(true);
      const entries = await service.listPlanEntries({ year: 2026 });
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({
        categoryId: cat.id,
        month: '2026-01',
        amountMinor: 500_000,
        currency: 'PLN',
      });
    });

    it('updates the same entry keeping id and createdAt', async () => {
      const cat = await category();
      const first = await service.setPlanAmount(cat.id, '2026-01', 500_000);
      const second = await service.setPlanAmount(cat.id, '2026-01', 600_000);
      if (!first.ok || !second.ok || !first.value || !second.value) throw new Error('setup');

      expect(second.value.id).toBe(first.value.id);
      expect(second.value.createdAt).toBe(first.value.createdAt);
      expect(second.value.updatedAt > first.value.updatedAt).toBe(true);
      expect(second.value.amountMinor).toBe(600_000);
      expect(await service.listPlanEntries({ year: 2026 })).toHaveLength(1);
    });

    it('amount 0 deletes an existing entry and is a no-op without one', async () => {
      const cat = await category();
      await service.setPlanAmount(cat.id, '2026-02', 1_000);

      expect(await service.setPlanAmount(cat.id, '2026-02', 0)).toEqual({ ok: true, value: null });
      expect(await service.listPlanEntries({ year: 2026 })).toEqual([]);
      expect(await service.setPlanAmount(cat.id, '2026-03', 0)).toEqual({ ok: true, value: null });
      expect(await service.listPlanEntries({ year: 2026 })).toEqual([]);
    });

    it('rejects a negative amount, a bad month, an archived or missing category', async () => {
      const cat = await category();
      const archived = await category('income', 'Wpływ A');
      await service.setBudgetCategoryArchived(archived.id, true);

      const neg = await service.setPlanAmount(cat.id, '2026-01', -1);
      const month = await service.setPlanAmount(cat.id, '2026-13' as never, 100);
      const arch = await service.setPlanAmount(archived.id, '2026-01', 100);
      const missing = await service.setPlanAmount('missing', '2026-01', 100);

      expect(!neg.ok && neg.error.map((i) => i.field)).toEqual(['amountMinor']);
      expect(!month.ok && month.error.map((i) => i.field)).toEqual(['month']);
      expect(arch).toEqual({ ok: false, error: [{ field: 'categoryId', code: 'required' }] });
      expect(missing).toEqual({ ok: false, error: [{ field: 'categoryId', code: 'required' }] });
      expect(await service.listPlanEntries({ year: 2026 })).toEqual([]);
    });

    it('lists only entries of the requested year', async () => {
      const cat = await category();
      await service.setPlanAmount(cat.id, '2025-12', 1);
      await service.setPlanAmount(cat.id, '2026-06', 2);
      await service.setPlanAmount(cat.id, '2027-01', 3);

      expect((await service.listPlanEntries({ year: 2026 })).map((e) => e.month)).toEqual([
        '2026-06',
      ]);
    });
  });

  describe('budget transactions', () => {
    async function category(kind: 'income' | 'expense' | 'savings', name: string) {
      const r = await service.createBudgetCategory({ kind, name });
      if (!r.ok) throw new Error('setup');
      return r.value;
    }

    it('adds a transaction with trimmed details and PLN currency', async () => {
      const cat = await category('expense', 'Wydatek B');
      const result = await service.addTransaction({
        date: '2026-12-12',
        kind: 'expense',
        categoryId: cat.id,
        amountMinor: 120_050,
        details: ' Opis ',
      });

      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.value).toMatchObject({
        date: '2026-12-12',
        kind: 'expense',
        categoryId: cat.id,
        amountMinor: 120_050,
        currency: 'PLN',
        details: 'Opis',
      });
      expect(result.value.createdAt).toBe(result.value.updatedAt);
    });

    it('rejects zero amount, kind mismatch, archived or missing category and invalid date', async () => {
      const expense = await category('expense', 'Wydatek B');
      const archived = await category('expense', 'Wydatek Z');
      await service.setBudgetCategoryArchived(archived.id, true);
      const base = {
        date: '2026-12-12',
        kind: 'expense' as const,
        categoryId: expense.id,
        amountMinor: 100,
      };

      const zero = await service.addTransaction({ ...base, amountMinor: 0 });
      const mismatch = await service.addTransaction({ ...base, kind: 'income' });
      const arch = await service.addTransaction({ ...base, categoryId: archived.id });
      const missing = await service.addTransaction({ ...base, categoryId: 'missing' });
      const date = await service.addTransaction({ ...base, date: '2026-02-30' });

      expect(zero).toEqual({
        ok: false,
        error: [{ field: 'amountMinor', code: 'mustBePositive' }],
      });
      expect(mismatch).toEqual({ ok: false, error: [{ field: 'kind', code: 'kindMismatch' }] });
      expect(arch).toEqual({ ok: false, error: [{ field: 'categoryId', code: 'required' }] });
      expect(missing).toEqual({ ok: false, error: [{ field: 'categoryId', code: 'required' }] });
      expect(date).toEqual({ ok: false, error: [{ field: 'date', code: 'invalidDate' }] });
      expect(await service.listTransactions()).toEqual([]);
    });

    it('accepts a future date', async () => {
      const cat = await category('income', 'Wpływ A');
      const result = await service.addTransaction({
        date: '2030-01-01',
        kind: 'income',
        categoryId: cat.id,
        amountMinor: 1,
      });
      expect(result.ok).toBe(true);
    });

    it('updates keeping id, createdAt and importBatchId; empty details removes the field', async () => {
      const cat = await category('expense', 'Wydatek B');
      const created = await service.addTransaction({
        date: '2026-12-12',
        kind: 'expense',
        categoryId: cat.id,
        amountMinor: 100,
        details: 'Opis',
      });
      if (!created.ok) throw new Error('setup');
      const { putTransaction } = await import('../storage');
      await putTransaction(db, { ...created.value, importBatchId: 'batch-1' });

      const updated = await service.updateTransaction(created.value.id, {
        date: '2026-12-13',
        kind: 'expense',
        categoryId: cat.id,
        amountMinor: 130_000,
        details: '  ',
      });

      expect(updated.ok).toBe(true);
      if (!updated.ok) return;
      expect(updated.value.id).toBe(created.value.id);
      expect(updated.value.createdAt).toBe(created.value.createdAt);
      expect(updated.value.updatedAt > created.value.updatedAt).toBe(true);
      expect(updated.value.importBatchId).toBe('batch-1');
      expect(updated.value.amountMinor).toBe(130_000);
      expect('details' in updated.value).toBe(false);
    });

    it('allows keeping the current archived category but not moving to another archived one', async () => {
      const current = await category('expense', 'Wydatek B');
      const other = await category('expense', 'Wydatek C');
      const created = await service.addTransaction({
        date: '2026-12-12',
        kind: 'expense',
        categoryId: current.id,
        amountMinor: 100,
      });
      if (!created.ok) throw new Error('setup');
      await service.setBudgetCategoryArchived(current.id, true);
      await service.setBudgetCategoryArchived(other.id, true);
      const draft = { date: '2026-12-12', kind: 'expense' as const, amountMinor: 200 };

      expect(
        (await service.updateTransaction(created.value.id, { ...draft, categoryId: current.id }))
          .ok,
      ).toBe(true);
      expect(
        await service.updateTransaction(created.value.id, { ...draft, categoryId: other.id }),
      ).toEqual({ ok: false, error: [{ field: 'categoryId', code: 'required' }] });
    });

    it('throws NotFoundError when updating or deleting a missing transaction', async () => {
      const cat = await category('income', 'Wpływ A');
      await expect(
        service.updateTransaction('missing', {
          date: '2026-12-12',
          kind: 'income',
          categoryId: cat.id,
          amountMinor: 1,
        }),
      ).rejects.toBeInstanceOf(NotFoundError);
      await expect(service.deleteTransaction('missing')).rejects.toBeInstanceOf(NotFoundError);
    });

    it('deletes and lists transactions in an inclusive range ordered by D14', async () => {
      const cat = await category('income', 'Wpływ A');
      const ids: string[] = [];
      for (const date of ['2026-11-30', '2026-12-01', '2026-12-31', '2027-01-01']) {
        const r = await service.addTransaction({
          date,
          kind: 'income',
          categoryId: cat.id,
          amountMinor: 1,
        });
        if (!r.ok) throw new Error('setup');
        ids.push(r.value.id);
      }

      const dec = await service.listTransactions({ from: '2026-12-01', to: '2026-12-31' });
      expect(dec.map((t) => t.date)).toEqual(['2026-12-01', '2026-12-31']);

      await service.deleteTransaction(ids[1]!);
      expect((await service.listTransactions()).map((t) => t.date)).toEqual([
        '2026-11-30',
        '2026-12-31',
        '2027-01-01',
      ]);
    });
  });

  describe('budget category capital link', () => {
    async function setup() {
      const classes = await service.listAssetClasses();
      const classA = classes[0]!;
      const classB = classes[1]!;
      const holding = await service.createHolding({ assetClassId: classA.id, name: 'Pozycja A' });
      if (!holding.ok) throw new Error('setup');
      const savings = await service.createBudgetCategory({
        kind: 'savings',
        name: 'Oszczędność C',
      });
      if (!savings.ok) throw new Error('setup');
      return { classA, classB, holding: holding.value, savings: savings.value };
    }

    it('links to a holding, then to a class, keeping exactly one field', async () => {
      const { classB, holding, savings } = await setup();

      const toHolding = await service.setBudgetCategoryLink(savings.id, { holdingId: holding.id });
      expect(toHolding.ok).toBe(true);
      if (!toHolding.ok) return;
      expect(toHolding.value.linkedHoldingId).toBe(holding.id);
      expect('linkedAssetClassId' in toHolding.value).toBe(false);
      expect(toHolding.value.updatedAt > savings.updatedAt).toBe(true);

      const toClass = await service.setBudgetCategoryLink(savings.id, { assetClassId: classB.id });
      expect(toClass.ok).toBe(true);
      if (!toClass.ok) return;
      expect(toClass.value.linkedAssetClassId).toBe(classB.id);
      expect('linkedHoldingId' in toClass.value).toBe(false);
    });

    it('removes both fields with null', async () => {
      const { holding, savings } = await setup();
      await service.setBudgetCategoryLink(savings.id, { holdingId: holding.id });

      const cleared = await service.setBudgetCategoryLink(savings.id, null);

      expect(cleared.ok).toBe(true);
      if (!cleared.ok) return;
      expect('linkedHoldingId' in cleared.value).toBe(false);
      expect('linkedAssetClassId' in cleared.value).toBe(false);
    });

    it('rejects non-savings categories with kindMismatch', async () => {
      const { classA } = await setup();
      const expense = await service.createBudgetCategory({ kind: 'expense', name: 'Wydatek B' });
      if (!expense.ok) throw new Error('setup');

      expect(
        await service.setBudgetCategoryLink(expense.value.id, { assetClassId: classA.id }),
      ).toEqual({ ok: false, error: [{ field: 'kind', code: 'kindMismatch' }] });
    });

    it('rejects missing and archived targets but allows re-saving the current archived one', async () => {
      const { classB, holding, savings } = await setup();
      const required = { ok: false, error: [{ field: 'link', code: 'required' }] };

      expect(await service.setBudgetCategoryLink(savings.id, { holdingId: 'missing' })).toEqual(
        required,
      );
      await service.setAssetClassArchived(classB.id, true);
      expect(await service.setBudgetCategoryLink(savings.id, { assetClassId: classB.id })).toEqual(
        required,
      );

      await service.setBudgetCategoryLink(savings.id, { holdingId: holding.id });
      await service.setHoldingArchived(holding.id, true);
      const again = await service.setBudgetCategoryLink(savings.id, { holdingId: holding.id });
      expect(again.ok).toBe(true);
    });

    it('throws NotFoundError for a missing category', async () => {
      await expect(service.setBudgetCategoryLink('missing', null)).rejects.toBeInstanceOf(
        NotFoundError,
      );
    });

    it('keeps the link after rename and archive', async () => {
      const { holding, savings } = await setup();
      await service.setBudgetCategoryLink(savings.id, { holdingId: holding.id });

      const renamed = await service.renameBudgetCategory(savings.id, 'Oszczędność D');
      const archived = await service.setBudgetCategoryArchived(savings.id, true);

      expect(renamed.ok && renamed.value.linkedHoldingId).toBe(holding.id);
      expect(archived.ok && archived.value.linkedHoldingId).toBe(holding.id);
    });
  });

  describe('plan import (T27)', () => {
    const amounts = (values: Record<string, number>) => new Map(Object.entries(values));

    it('creates missing categories, reuses active ones and writes only the chosen year', async () => {
      const existing = await service.createBudgetCategory({ kind: 'expense', name: 'Wydatek A' });
      if (!existing.ok) throw new Error('setup');
      await service.setPlanAmount(existing.value.id, '2026-02', 700);

      const result = await service.commitPlanImport({
        year: 2026,
        categories: [
          { kind: 'expense', name: 'wydatek a', amounts: amounts({ '2026-01': 100 }) },
          { kind: 'income', name: 'Wpływ B', amounts: amounts({ '2026-01': 5, '2027-01': 9 }) },
          { kind: 'income', name: 'Wpływ C', amounts: amounts({}) },
        ],
      });

      expect(result).toEqual({ ok: true, value: { entries: 2, categories: 2 } });
      expect((await service.listBudgetCategories()).map((c) => [c.kind, c.name, c.order])).toEqual([
        ['income', 'Wpływ B', 0],
        ['income', 'Wpływ C', 1],
        ['expense', 'Wydatek A', 0],
      ]);
      expect((await service.listPlanEntries({ year: 2026 })).map((e) => e.amountMinor)).toEqual(
        expect.arrayContaining([100, 5, 700]),
      );
      expect(await service.listPlanEntries({ year: 2027 })).toEqual([]);
      const { json } = await service.exportBackup();
      expect((await service.previewImport(json)).ok).toBe(true);
    });

    it('rejects an import without changes', async () => {
      expect(await service.commitPlanImport({ year: 2026, categories: [] })).toEqual({
        ok: false,
        error: 'nothingToImport',
      });
    });
  });

  describe('plan proposal (T33)', () => {
    it('writes the target year, replaces given cells and leaves the source year', async () => {
      const created = await service.createBudgetCategory({ kind: 'expense', name: 'Wydatek A' });
      if (!created.ok) throw new Error('setup');
      const categoryId = created.value.id;
      await service.setPlanAmount(categoryId, '2026-01', 100);
      await service.setPlanAmount(categoryId, '2027-01', 7);
      await service.setPlanAmount(categoryId, '2027-03', 9);

      expect(
        await service.commitPlanProposal({
          year: 2027,
          amounts: [
            { categoryId, month: '2027-01', amountMinor: 105 },
            { categoryId, month: '2027-02', amountMinor: 210 },
          ],
        }),
      ).toEqual({ ok: true, value: { entries: 2 } });

      const plan = async (year: number) =>
        (await service.listPlanEntries({ year })).map((e) => [e.month, e.amountMinor]);
      expect(await plan(2027)).toEqual([
        ['2027-01', 105],
        ['2027-02', 210],
        ['2027-03', 9],
      ]);
      expect(await plan(2026)).toEqual([['2026-01', 100]]);
    });

    it('writes nothing when one amount is wrong or a category is missing', async () => {
      const created = await service.createBudgetCategory({ kind: 'expense', name: 'Wydatek A' });
      if (!created.ok) throw new Error('setup');
      const good = { categoryId: created.value.id, month: '2027-01', amountMinor: 100 };

      expect(await service.commitPlanProposal({ year: 2027, amounts: [] })).toEqual({
        ok: false,
        error: 'nothingToSave',
      });
      for (const wrong of [
        { ...good, month: '2026-02' },
        { ...good, amountMinor: 0 },
        { ...good, amountMinor: -1 },
      ]) {
        expect(await service.commitPlanProposal({ year: 2027, amounts: [good, wrong] })).toEqual({
          ok: false,
          error: 'invalidDraft',
        });
      }
      await expect(
        service.commitPlanProposal({
          year: 2027,
          amounts: [good, { ...good, categoryId: 'missing' }],
        }),
      ).rejects.toThrow();
      expect(await service.listPlanEntries({ year: 2027 })).toEqual([]);
    });
  });

  describe('deletions (T25)', () => {
    it('allows reusing the name of a deleted category and keeps moving the rest', async () => {
      const ids: string[] = [];
      for (const name of ['A', 'B', 'C']) {
        const created = await service.createBudgetCategory({ kind: 'expense', name });
        if (!created.ok) throw new Error('setup');
        ids.push(created.value.id);
      }
      expect((await service.deleteBudgetCategory(ids[1]!)).status).toBe('deleted');
      await service.moveBudgetCategory(ids[2]!, 'up');
      expect((await service.listBudgetCategories()).map((c) => c.name)).toEqual(['C', 'A']);
      expect((await service.createBudgetCategory({ kind: 'expense', name: 'B' })).ok).toBe(true);
    });

    it('exports a valid backup after deletions and does not re-seed classes', async () => {
      const category = await service.createBudgetCategory({ kind: 'expense', name: 'A' });
      if (!category.ok) throw new Error('setup');
      await service.setPlanAmount(category.value.id, '2026-12', 100);
      await service.deleteBudgetCategory(category.value.id);
      for (const item of await service.listAssetClasses()) {
        expect((await service.deleteAssetClass(item.id)).status).toBe('deleted');
      }
      expect(await ensureSeeded(db, deps)).toBe(false);
      expect(await service.listAssetClasses()).toEqual([]);

      const { json } = await service.exportBackup();
      expect((await service.previewImport(json)).ok).toBe(true);
    });
  });
});

describe('capitalService — transaction import (T20)', () => {
  let db: CapitalDatabase;
  let dbName: string;
  let service: CapitalService;

  const MAPPING = {
    headerRow: 0,
    columns: { date: 0, kind: 1, category: 2, amount: 3, details: 4 },
  };

  async function setup(): Promise<{ existingId: string }> {
    const created = await service.createBudgetCategory({ kind: 'expense', name: 'Wydatek A' });
    if (!created.ok) throw new Error('setup');
    const added = await service.addTransaction({
      date: '2026-12-01',
      kind: 'expense',
      categoryId: created.value.id,
      amountMinor: 1_000,
    });
    if (!added.ok) throw new Error('setup');
    return { existingId: created.value.id };
  }

  async function report(rows: RawSheet['rows']) {
    return buildTransactionImport({
      sheet: { name: 'Arkusz', rows: [['Data', 'Typ', 'Kategoria', 'Kwota', 'Opis'], ...rows] },
      mapping: MAPPING,
      resolutions: new Map(),
      categories: await service.listBudgetCategories({ includeArchived: true }),
      transactions: await service.listTransactions(),
    });
  }

  const ROWS: RawSheet['rows'] = [
    ['2026-12-01', 'Wydatek', 'Wydatek A', 10, null], // duplikat istniejącej
    ['2026-12-02', 'Wydatek', 'wydatek a', 20, 'Pozycja A'],
    ['2026-12-03', 'Wpływ', 'Wpływ Z', 5000, null], // nowa kategoria
  ];

  function commit(r: TransactionImportReport, overrides: Partial<TransactionImportCommit> = {}) {
    return service.commitTransactionImport({
      report: r,
      resolutions: new Map(),
      source: 'csv',
      fileName: 'eksport.csv',
      backupRef: 'capital-backup-2026-12-19.json',
      skipDuplicates: true,
      ...overrides,
    });
  }

  beforeEach(async () => {
    const opened = await openTestDb();
    db = opened.db;
    dbName = opened.name;
    const deps = createDeterministicDeps();
    await ensureSeeded(db, deps);
    service = createCapitalService(db, deps);
  });

  afterEach(async () => {
    await closeAndDeleteDb(db, dbName);
  });

  it('commits valid drafts as one batch, skipping duplicates and creating new categories', async () => {
    const { existingId } = await setup();
    const result = await commit(await report(ROWS));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const batch = result.value;
    expect(batch).toMatchObject({
      source: 'csv',
      fileName: 'eksport.csv',
      backupRef: 'capital-backup-2026-12-19.json',
      counts: { transactions: 2, categories: 1 },
    });
    expect(await service.listImportBatches()).toEqual([batch]);

    const imported = (await service.listTransactions()).filter((t) => t.importBatchId === batch.id);
    expect(imported).toHaveLength(2);
    expect(imported[0]).toMatchObject({
      date: '2026-12-02',
      categoryId: existingId,
      amountMinor: 2_000,
      details: 'Pozycja A',
      currency: 'PLN',
    });

    const created = (await service.listBudgetCategories()).find((c) => c.name === 'Wpływ Z');
    expect(created).toMatchObject({ kind: 'income', importBatchId: batch.id, archived: false });
    expect(imported[1]!.categoryId).toBe(created!.id);
  });

  it('keeps duplicates when skipDuplicates is false', async () => {
    await setup();
    const result = await commit(await report(ROWS), { skipDuplicates: false });
    expect(result.ok && result.value.counts.transactions).toBe(3);
  });

  it('rejects stale category decisions and empty reports without writing anything', async () => {
    const { existingId } = await setup();
    const r = await report(ROWS);
    // Decyzje użytkownika zapisane w chwili raportu (kreator przekazuje pełną mapę).
    const resolutions = suggestCategoryResolutions(
      r.categoryKeys,
      await service.listBudgetCategories({ includeArchived: true }),
    );
    const before = await service.listTransactions();

    await service.setBudgetCategoryArchived(existingId, true);
    expect(await commit(r, { resolutions })).toEqual({ ok: false, error: 'staleCategories' });

    await service.setBudgetCategoryArchived(existingId, false);
    await service.createBudgetCategory({ kind: 'income', name: 'WPŁYW Z' });
    expect(await commit(r, { resolutions })).toEqual({ ok: false, error: 'staleCategories' });

    expect(await commit(await report([]))).toEqual({ ok: false, error: 'nothingToImport' });
    expect(await commit(await report([ROWS[0]!]))).toEqual({
      ok: false,
      error: 'nothingToImport',
    });

    expect(await service.listTransactions()).toEqual(before);
    expect(await service.listImportBatches()).toEqual([]);
  });

  it('undoes a batch once, then reports notFound', async () => {
    await setup();
    const committed = await commit(await report(ROWS));
    if (!committed.ok) throw new Error('commit');

    expect(await service.undoImportBatch(committed.value.id)).toEqual({
      ok: true,
      value: { transactions: 2, categories: 1, keptCategories: 0 },
    });
    expect(await service.listTransactions()).toHaveLength(1);
    expect((await service.listBudgetCategories()).map((c) => c.name)).not.toContain('Wpływ Z');
    expect(await service.undoImportBatch(committed.value.id)).toEqual({
      ok: false,
      error: 'notFound',
    });
  });
});
