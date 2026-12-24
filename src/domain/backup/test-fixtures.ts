import { BASE_CURRENCY, DEFAULT_LOCALE, type BackupData } from '../index';

/** Dane v3 z budżetem, `settings.budget` i jedną paczką importu. */
export function makeSyntheticBackupData(): BackupData {
  return {
    ...makeSyntheticCapitalData(),
    settings: {
      id: 'app',
      baseCurrency: BASE_CURRENCY,
      locale: DEFAULT_LOCALE,
      schemaVersion: 3,
      budget: {
        budgetStartYear: 2026,
        lateIncomeShift: { enabled: true, fromDay: 25 },
        savingsRateMode: 'allocated',
      },
    },
    budgetCategories: [
      {
        id: 'bcat-1',
        kind: 'income',
        name: 'Wpływ A',
        order: 0,
        archived: false,
        createdAt: '2026-01-01T09:00:00.000Z',
        updatedAt: '2026-01-01T09:00:00.000Z',
      },
      {
        id: 'bcat-2',
        kind: 'expense',
        name: 'Wydatek B',
        order: 0,
        archived: true,
        linkedAssetClassId: 'class-a',
        createdAt: '2026-01-01T09:01:00.000Z',
        updatedAt: '2026-03-01T09:00:00.000Z',
      },
    ],
    budgetPlanEntries: [
      {
        id: 'plan-1',
        categoryId: 'bcat-1',
        month: '2026-01',
        amountMinor: 500_000,
        currency: BASE_CURRENCY,
        createdAt: '2026-01-01T09:02:00.000Z',
        updatedAt: '2026-01-01T09:02:00.000Z',
      },
      {
        id: 'plan-2',
        categoryId: 'bcat-2',
        month: '2026-01',
        amountMinor: 0,
        currency: BASE_CURRENCY,
        createdAt: '2026-01-01T09:03:00.000Z',
        updatedAt: '2026-01-01T09:03:00.000Z',
      },
    ],
    transactions: [
      {
        id: 'tx-1',
        date: '2026-01-10',
        kind: 'income',
        categoryId: 'bcat-1',
        amountMinor: 480_000,
        currency: BASE_CURRENCY,
        createdAt: '2026-01-10T08:00:00.000Z',
        updatedAt: '2026-01-10T08:00:00.000Z',
      },
      {
        id: 'tx-2',
        date: '2026-01-12',
        kind: 'expense',
        categoryId: 'bcat-2',
        amountMinor: 12_345,
        currency: BASE_CURRENCY,
        details: 'Opis testowy',
        createdAt: '2026-01-12T08:00:00.000Z',
        updatedAt: '2026-01-12T08:00:00.000Z',
      },
      {
        id: 'tx-3',
        date: '2026-01-31',
        kind: 'income',
        categoryId: 'bcat-1',
        amountMinor: 1_000,
        currency: BASE_CURRENCY,
        importBatchId: 'batch-2026-01',
        createdAt: '2026-01-31T08:00:00.000Z',
        updatedAt: '2026-01-31T08:00:00.000Z',
      },
    ],
    importBatches: [
      {
        id: 'batch-2026-01',
        source: 'csv',
        fileName: 'eksport.csv',
        importedAt: '2026-01-31T08:00:00.000Z',
        counts: { transactions: 1, categories: 0 },
        backupRef: 'capital-backup-2026-01-31.json',
        createdAt: '2026-01-31T08:00:00.000Z',
        updatedAt: '2026-01-31T08:00:00.000Z',
      },
    ],
  };
}

/** Dane v3 bez budżetu i paczek (puste tablice, bez `settings.budget`). */
export function makeSyntheticCapitalData(): BackupData {
  return {
    settings: {
      id: 'app',
      baseCurrency: BASE_CURRENCY,
      locale: DEFAULT_LOCALE,
      schemaVersion: 3,
    },
    assetClasses: [
      {
        id: 'class-a',
        name: 'Klasa A',
        color: '#2563eb',
        order: 0,
        archived: false,
        createdAt: '2026-01-01T10:00:00.000Z',
        updatedAt: '2026-01-01T10:00:00.000Z',
      },
      {
        id: 'class-b',
        name: 'Klasa B',
        color: '#16a34a',
        order: 1,
        archived: true,
        createdAt: '2026-01-02T10:00:00.000Z',
        updatedAt: '2026-02-01T10:00:00.000Z',
      },
    ],
    holdings: [
      {
        id: 'holding-1',
        assetClassId: 'class-a',
        name: 'Fundusz A',
        currency: BASE_CURRENCY,
        order: 0,
        archived: false,
        createdAt: '2026-01-03T10:00:00.000Z',
        updatedAt: '2026-01-03T10:00:00.000Z',
      },
      {
        id: 'holding-2',
        assetClassId: 'class-a',
        name: 'Lokata B',
        currency: BASE_CURRENCY,
        order: 1,
        archived: false,
        createdAt: '2026-01-04T10:00:00.000Z',
        updatedAt: '2026-01-04T10:00:00.000Z',
      },
      {
        id: 'holding-3',
        assetClassId: 'class-b',
        name: 'Obligacja C',
        currency: BASE_CURRENCY,
        note: 'Notatka testowa do pozycji zarchiwizowanej',
        order: 0,
        archived: true,
        createdAt: '2026-01-05T10:00:00.000Z',
        updatedAt: '2026-02-05T10:00:00.000Z',
      },
    ],
    valuations: [
      {
        id: 'val-1',
        holdingId: 'holding-1',
        date: '2026-01-15',
        amountMinor: 100_000,
        currency: BASE_CURRENCY,
        createdAt: '2026-01-15T12:00:00.000Z',
        updatedAt: '2026-01-15T12:00:00.000Z',
      },
      {
        id: 'val-2',
        holdingId: 'holding-1',
        date: '2026-02-15',
        amountMinor: 125_500,
        currency: BASE_CURRENCY,
        createdAt: '2026-02-15T12:00:00.000Z',
        updatedAt: '2026-02-15T12:00:00.000Z',
      },
      {
        id: 'val-3',
        holdingId: 'holding-2',
        date: '2026-02-20',
        amountMinor: 50_000,
        currency: BASE_CURRENCY,
        importBatchId: 'batch-2026-02',
        createdAt: '2026-02-20T12:00:00.000Z',
        updatedAt: '2026-02-20T12:00:00.000Z',
      },
      {
        id: 'val-4',
        holdingId: 'holding-3',
        date: '2026-01-20',
        amountMinor: -10_000,
        currency: BASE_CURRENCY,
        createdAt: '2026-01-20T12:00:00.000Z',
        updatedAt: '2026-01-20T12:00:00.000Z',
      },
    ],
    budgetCategories: [],
    budgetPlanEntries: [],
    transactions: [],
    importBatches: [],
  };
}

/** Surowy plik kopii v1 (sprzed T12): bez pól budżetu, `schemaVersion: 1`. */
export function makeSyntheticBackupFileV1(exportedAt: string): Record<string, unknown> {
  const capital = makeSyntheticCapitalData();
  return {
    format: 'capital-backup',
    schemaVersion: 1,
    exportedAt,
    data: {
      settings: { ...capital.settings, schemaVersion: 1 },
      assetClasses: capital.assetClasses,
      holdings: capital.holdings,
      valuations: capital.valuations,
    },
  };
}

/** Surowy plik kopii v2 (sprzed T20): z budżetem, bez `importBatches`, `schemaVersion: 2`. */
export function makeSyntheticBackupFileV2(exportedAt: string): Record<string, unknown> {
  const { importBatches: _omit, ...data } = makeSyntheticBackupData();
  void _omit;
  return {
    format: 'capital-backup',
    schemaVersion: 2,
    exportedAt,
    data: {
      ...data,
      settings: { ...data.settings, schemaVersion: 2 },
    },
  };
}
