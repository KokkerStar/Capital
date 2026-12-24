import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BASE_CURRENCY, type BudgetCategory, type BudgetPlanEntry } from '../domain';
import type { CapitalDatabase } from './db';
import { commitPlanEntries } from './planImport';
import {
  listBudgetCategories,
  listPlanEntries,
  putBudgetCategory,
  putPlanEntry,
} from './repositories';
import { closeAndDeleteDb, openTestDb } from './test-utils';

const TS = '2026-12-24T10:00:00.000Z';
const LATER = '2026-12-25T10:00:00.000Z';

const category = (id: string, archived = false): BudgetCategory => ({
  id,
  kind: 'expense',
  name: `Wydatek ${id}`,
  order: 0,
  archived,
  createdAt: TS,
  updatedAt: TS,
});

const entry = (id: string, categoryId: string, month: string, amountMinor: number, at = TS) =>
  ({
    id,
    categoryId,
    month,
    amountMinor,
    currency: BASE_CURRENCY,
    createdAt: at,
    updatedAt: at,
  }) satisfies BudgetPlanEntry;

describe('commitPlanEntries', () => {
  let db: CapitalDatabase;
  let dbName: string;

  beforeEach(async () => {
    ({ db, name: dbName } = await openTestDb());
    await putBudgetCategory(db, category('a'));
    await putPlanEntry(db, entry('old', 'a', '2026-01', 100));
    await putPlanEntry(db, entry('kept', 'a', '2026-02', 200));
  });

  afterEach(async () => {
    await closeAndDeleteDb(db, dbName);
  });

  it('adds categories, updates existing entries in place and leaves other months alone', async () => {
    await commitPlanEntries(db, {
      categories: [category('b')],
      entries: [entry('n1', 'a', '2026-01', 900, LATER), entry('n2', 'b', '2026-01', 50, LATER)],
    });
    expect((await listBudgetCategories(db)).map((c) => c.id)).toEqual(['a', 'b']);
    expect(await listPlanEntries(db)).toEqual([
      { ...entry('old', 'a', '2026-01', 900), updatedAt: LATER },
      entry('n2', 'b', '2026-01', 50, LATER),
      entry('kept', 'a', '2026-02', 200),
    ]);
  });

  it.each([
    ['unknown', 'ghost'],
    ['archived', 'z'],
  ])('changes nothing when a category is %s', async (_name, categoryId) => {
    await putBudgetCategory(db, category('z', true));
    await expect(
      commitPlanEntries(db, {
        categories: [category('b')],
        entries: [entry('n1', 'a', '2026-01', 900), entry('n2', categoryId, '2026-01', 1)],
      }),
    ).rejects.toThrow();
    expect((await listBudgetCategories(db)).map((c) => c.id)).toEqual(['a']);
    expect((await listPlanEntries(db)).map((e) => e.amountMinor)).toEqual([100, 200]);
  });
});
