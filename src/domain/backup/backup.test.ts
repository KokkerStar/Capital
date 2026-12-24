import { describe, expect, it } from 'vitest';
import {
  BACKUP_FORMAT,
  BACKUP_SCHEMA_VERSION,
  backupFileName,
  countBackup,
  parseBackup,
  serializeBackup,
} from './backup';
import {
  makeSyntheticBackupData,
  makeSyntheticBackupFileV1,
  makeSyntheticBackupFileV2,
  makeSyntheticCapitalData,
} from './test-fixtures';

const EXPORTED_AT = '2026-12-20T10:15:00.000Z';

function makeRawBackup(): Record<string, unknown> {
  return JSON.parse(serializeBackup(makeSyntheticBackupData(), EXPORTED_AT)) as Record<
    string,
    unknown
  >;
}

describe('backup serialization and helpers', () => {
  it('formats backup file name from ISO date', () => {
    expect(backupFileName('2026-12-20')).toBe('capital-backup-2026-12-20.json');
  });

  it('counts records in BackupData', () => {
    const data = makeSyntheticBackupData();
    expect(countBackup(data)).toEqual({
      assetClasses: 2,
      holdings: 3,
      valuations: 4,
      budgetCategories: 2,
      budgetPlanEntries: 2,
      transactions: 3,
      importBatches: 1,
    });
  });

  it('serializes deterministically regardless of input array order and without mutating input', () => {
    const data = makeSyntheticBackupData();
    const reversed = {
      settings: { ...data.settings },
      assetClasses: [...data.assetClasses].reverse(),
      holdings: [...data.holdings].reverse(),
      valuations: [...data.valuations].reverse(),
      budgetCategories: [...data.budgetCategories].reverse(),
      budgetPlanEntries: [...data.budgetPlanEntries].reverse(),
      transactions: [...data.transactions].reverse(),
      importBatches: [...data.importBatches].reverse(),
    };
    const originalHoldingIds = reversed.holdings.map((h) => h.id);

    const jsonA = serializeBackup(data, EXPORTED_AT);
    const jsonB = serializeBackup(reversed, EXPORTED_AT);

    expect(jsonA).toBe(jsonB);
    expect(jsonA.endsWith('\n')).toBe(true);
    expect(reversed.holdings.map((h) => h.id)).toEqual(originalHoldingIds);

    const parsed = JSON.parse(jsonA);
    expect(parsed.format).toBe(BACKUP_FORMAT);
    expect(parsed.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
    expect(parsed.exportedAt).toBe(EXPORTED_AT);
    expect(parsed.data).toEqual(data);
  });
});

describe('parseBackup', () => {
  it('round-trips serializeBackup(d, t) with all fields preserved', () => {
    const data = makeSyntheticBackupData();
    const json = serializeBackup(data, EXPORTED_AT);
    const result = parseBackup(json);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.format).toBe(BACKUP_FORMAT);
      expect(result.value.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
      expect(result.value.exportedAt).toBe(EXPORTED_AT);
      expect(result.value.data).toEqual(data);
    }
  });

  it('preserves archived records, note, and importBatchId', () => {
    const data = makeSyntheticBackupData();
    const result = parseBackup(serializeBackup(data, EXPORTED_AT));

    expect(result.ok).toBe(true);
    if (result.ok) {
      const archivedClass = result.value.data.assetClasses.find((c) => c.id === 'class-b');
      const archivedHolding = result.value.data.holdings.find((h) => h.id === 'holding-3');
      const importedValuation = result.value.data.valuations.find((v) => v.id === 'val-3');

      expect(archivedClass?.archived).toBe(true);
      expect(archivedHolding?.archived).toBe(true);
      expect(archivedHolding?.note).toBe('Notatka testowa do pozycji zarchiwizowanej');
      expect(importedValuation?.importBatchId).toBe('batch-2026-02');
    }
  });

  it('returns invalidJson for non-JSON input', () => {
    expect(parseBackup('nie json')).toEqual({
      ok: false,
      error: [{ path: '', code: 'invalidJson' }],
    });
  });

  it('returns notCapitalBackup for empty object or wrong format', () => {
    expect(parseBackup('{}')).toEqual({
      ok: false,
      error: [{ path: '', code: 'notCapitalBackup' }],
    });
    expect(parseBackup(JSON.stringify({ format: 'inny', schemaVersion: 1, data: {} }))).toEqual({
      ok: false,
      error: [{ path: '', code: 'notCapitalBackup' }],
    });
  });

  it('returns newerSchema for schemaVersion > BACKUP_SCHEMA_VERSION and unsupportedSchema for 0 or string', () => {
    const newer = makeRawBackup();
    newer.schemaVersion = 4;
    const resNewer = parseBackup(JSON.stringify(newer));
    expect(resNewer.ok).toBe(false);
    if (!resNewer.ok) {
      expect(resNewer.error).toEqual([{ path: '', code: 'newerSchema' }]);
    }

    const zero = makeRawBackup();
    zero.schemaVersion = 0;
    const resZero = parseBackup(JSON.stringify(zero));
    expect(resZero.ok).toBe(false);
    if (!resZero.ok) {
      expect(resZero.error).toEqual([{ path: '', code: 'unsupportedSchema' }]);
    }

    const str = makeRawBackup();
    str.schemaVersion = '1';
    const resStr = parseBackup(JSON.stringify(str));
    expect(resStr.ok).toBe(false);
    if (!resStr.ok) {
      expect(resStr.error).toEqual([{ path: '', code: 'unsupportedSchema' }]);
    }
  });

  it('reports invalidField for float amountMinor in valuations[1]', () => {
    const raw = makeRawBackup();
    const data = raw.data as { valuations: Array<Record<string, unknown>> };
    data.valuations[1]!.amountMinor = 12.5;

    const result = parseBackup(JSON.stringify(raw));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContainEqual({
        path: 'data.valuations[1].amountMinor',
        code: 'invalidField',
      });
    }
  });

  it('collects multiple issues across different records instead of stopping at first', () => {
    const raw = makeRawBackup();
    const data = raw.data as {
      assetClasses: Array<Record<string, unknown>>;
      valuations: Array<Record<string, unknown>>;
    };
    data.assetClasses[0]!.color = 'red';
    data.valuations[0]!.date = '2026-02-30';

    const result = parseBackup(JSON.stringify(raw));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContainEqual({
        path: 'data.assetClasses[0].color',
        code: 'invalidField',
      });
      expect(result.error).toContainEqual({
        path: 'data.valuations[0].date',
        code: 'invalidField',
      });
    }
  });

  it('reports duplicateId with path of the second duplicate record', () => {
    const raw = makeRawBackup();
    const data = raw.data as { holdings: Array<Record<string, unknown>> };
    data.holdings[1]!.id = data.holdings[0]!.id;

    const result = parseBackup(JSON.stringify(raw));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContainEqual({
        path: 'data.holdings[1].id',
        code: 'duplicateId',
      });
    }
  });

  it('reports missingReference for non-existent holding.assetClassId and valuation.holdingId', () => {
    const raw = makeRawBackup();
    const data = raw.data as {
      holdings: Array<Record<string, unknown>>;
      valuations: Array<Record<string, unknown>>;
    };
    data.holdings[0]!.assetClassId = 'non-existent-class';
    data.valuations[2]!.holdingId = 'non-existent-holding';

    const result = parseBackup(JSON.stringify(raw));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContainEqual({
        path: 'data.holdings[0].assetClassId',
        code: 'missingReference',
      });
      expect(result.error).toContainEqual({
        path: 'data.valuations[2].holdingId',
        code: 'missingReference',
      });
    }
  });

  it('reports unsupportedCurrency for non-BASE_CURRENCY', () => {
    const raw = makeRawBackup();
    const data = raw.data as {
      holdings: Array<Record<string, unknown>>;
      valuations: Array<Record<string, unknown>>;
    };
    data.holdings[0]!.currency = 'EUR';
    data.valuations[0]!.currency = 'USD';

    const result = parseBackup(JSON.stringify(raw));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContainEqual({
        path: 'data.holdings[0].currency',
        code: 'unsupportedCurrency',
      });
      expect(result.error).toContainEqual({
        path: 'data.valuations[0].currency',
        code: 'unsupportedCurrency',
      });
    }
  });

  it('ignores unknown extra fields in records and strips them from output', () => {
    const raw = makeRawBackup();
    const data = raw.data as {
      settings: Record<string, unknown>;
      assetClasses: Array<Record<string, unknown>>;
      holdings: Array<Record<string, unknown>>;
      valuations: Array<Record<string, unknown>>;
    };
    data.settings.extra = 'ignore-me';
    data.assetClasses[0]!.extra = 123;
    data.holdings[0]!.extra = true;
    data.valuations[0]!.extra = { nested: true };

    const result = parseBackup(JSON.stringify(raw));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect('extra' in result.value.data.settings).toBe(false);
      expect('extra' in result.value.data.assetClasses[0]!).toBe(false);
      expect('extra' in result.value.data.holdings[0]!).toBe(false);
      expect('extra' in result.value.data.valuations[0]!).toBe(false);
    }
  });
});

type RawRecords = Array<Record<string, unknown>>;

function budgetOf(raw: Record<string, unknown>): {
  settings: Record<string, unknown>;
  budgetCategories: RawRecords;
  budgetPlanEntries: RawRecords;
  transactions: RawRecords;
} {
  return raw.data as {
    settings: Record<string, unknown>;
    budgetCategories: RawRecords;
    budgetPlanEntries: RawRecords;
    transactions: RawRecords;
  };
}

describe('parseBackup — budget (schema v2)', () => {
  it('migrates a v1 file (no budget fields) to v3 with empty budget arrays and batches', () => {
    const result = parseBackup(JSON.stringify(makeSyntheticBackupFileV1(EXPORTED_AT)));

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.schemaVersion).toBe(3);
      expect(result.value.data.importBatches).toEqual([]);
      expect(result.value.data).toEqual(makeSyntheticCapitalData());
      expect(result.value.data.budgetCategories).toEqual([]);
      expect(result.value.data.budgetPlanEntries).toEqual([]);
      expect(result.value.data.transactions).toEqual([]);
    }
  });

  it('round-trips v2 with budget records and settings.budget', () => {
    const data = makeSyntheticBackupData();
    const result = parseBackup(serializeBackup(data, EXPORTED_AT));

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.data).toEqual(data);
      expect(result.value.data.settings.budget).toEqual(data.settings.budget);
      expect(result.value.data.budgetCategories[1]?.linkedAssetClassId).toBe('class-a');
      expect(result.value.data.transactions.find((t) => t.id === 'tx-2')?.details).toBe(
        'Opis testowy',
      );
    }
  });

  it('reports missingReference for unknown categoryId and invalidField for kind mismatch', () => {
    const raw = makeRawBackup();
    const data = budgetOf(raw);
    data.transactions[0]!.categoryId = 'no-such-category';
    data.transactions[1]!.kind = 'income';
    data.budgetPlanEntries[0]!.categoryId = 'no-such-category';

    const result = parseBackup(JSON.stringify(raw));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContainEqual({
        path: 'data.transactions[0].categoryId',
        code: 'missingReference',
      });
      expect(result.error).toContainEqual({
        path: 'data.transactions[1].kind',
        code: 'invalidField',
      });
      expect(result.error).toContainEqual({
        path: 'data.budgetPlanEntries[0].categoryId',
        code: 'missingReference',
      });
    }
  });

  it('reports duplicatePlanEntry with path of the second entry for the same category and month', () => {
    const raw = makeRawBackup();
    const data = budgetOf(raw);
    data.budgetPlanEntries[1]!.categoryId = data.budgetPlanEntries[0]!.categoryId;
    data.budgetPlanEntries[1]!.month = data.budgetPlanEntries[0]!.month;

    const result = parseBackup(JSON.stringify(raw));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toEqual([
        { path: 'data.budgetPlanEntries[1]', code: 'duplicatePlanEntry' },
      ]);
    }
  });

  it('reports invalidField for negative plan amount and zero transaction amount', () => {
    const raw = makeRawBackup();
    const data = budgetOf(raw);
    data.budgetPlanEntries[0]!.amountMinor = -1;
    data.transactions[0]!.amountMinor = 0;

    const result = parseBackup(JSON.stringify(raw));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContainEqual({
        path: 'data.budgetPlanEntries[0].amountMinor',
        code: 'invalidField',
      });
      expect(result.error).toContainEqual({
        path: 'data.transactions[0].amountMinor',
        code: 'invalidField',
      });
    }
  });

  it('reports invalidField for budget settings out of range', () => {
    const raw = makeRawBackup();
    const budget = budgetOf(raw).settings.budget as { lateIncomeShift: { fromDay: number } };
    budget.lateIncomeShift.fromDay = 40;

    const result = parseBackup(JSON.stringify(raw));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toEqual([
        { path: 'data.settings.budget.lateIncomeShift.fromDay', code: 'invalidField' },
      ]);
    }
  });

  it('reports invalidField for bad category, month, date and details', () => {
    const raw = makeRawBackup();
    const data = budgetOf(raw);
    data.budgetCategories[0]!.kind = 'other';
    data.budgetCategories[1]!.name = '';
    data.budgetPlanEntries[1]!.month = '2026-13';
    data.transactions[2]!.date = '2026-02-30';
    data.transactions[1]!.details = 'x'.repeat(501);

    const result = parseBackup(JSON.stringify(raw));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toEqual(
        expect.arrayContaining([
          { path: 'data.budgetCategories[0].kind', code: 'invalidField' },
          { path: 'data.budgetCategories[1].name', code: 'invalidField' },
          { path: 'data.budgetPlanEntries[1].month', code: 'invalidField' },
          { path: 'data.transactions[2].date', code: 'invalidField' },
          { path: 'data.transactions[1].details', code: 'invalidField' },
        ]),
      );
    }
  });

  it('reports invalidField when a v2 file lacks budget arrays', () => {
    const raw = makeRawBackup();
    delete (raw.data as Record<string, unknown>).transactions;

    const result = parseBackup(JSON.stringify(raw));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toEqual([{ path: 'data.transactions', code: 'invalidField' }]);
    }
  });
});

describe('parseBackup — import batches (schema v3)', () => {
  it('migrates a v2 file to v3 with an empty batch list and keeps importBatchId on records', () => {
    const result = parseBackup(JSON.stringify(makeSyntheticBackupFileV2(EXPORTED_AT)));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.schemaVersion).toBe(3);
      expect(result.value.data).toEqual({ ...makeSyntheticBackupData(), importBatches: [] });
    }
  });

  it('round-trips v3 with an import batch', () => {
    const data = makeSyntheticBackupData();
    const result = parseBackup(serializeBackup(data, EXPORTED_AT));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.data.importBatches).toEqual(data.importBatches);
      expect(result.value.data).toEqual(data);
    }
  });

  it('reports invalid batch fields and duplicate batch ids', () => {
    const raw = makeRawBackup();
    const data = raw.data as { importBatches: Record<string, unknown>[] };
    const batch = data.importBatches[0]!;
    data.importBatches.push({ ...batch });
    data.importBatches.push({
      ...batch,
      id: 'batch-x',
      source: 'xls',
      fileName: '',
      counts: { transactions: -1, categories: 0 },
    });
    const result = parseBackup(JSON.stringify(raw));
    expect(result).toEqual({
      ok: false,
      error: [
        { path: 'data.importBatches[1].id', code: 'duplicateId' },
        { path: 'data.importBatches[2].source', code: 'invalidField' },
        { path: 'data.importBatches[2].fileName', code: 'invalidField' },
        { path: 'data.importBatches[2].counts', code: 'invalidField' },
      ],
    });
  });

  it('reports invalidField when a v3 file lacks importBatches', () => {
    const raw = makeRawBackup();
    delete (raw.data as Record<string, unknown>).importBatches;
    expect(parseBackup(JSON.stringify(raw))).toEqual({
      ok: false,
      error: [{ path: 'data.importBatches', code: 'invalidField' }],
    });
  });
});
