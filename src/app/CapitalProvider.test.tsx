import 'fake-indexeddb/auto';
import { StrictMode, useEffect, type JSX } from 'react';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildTransactionImport,
  parseBackup,
  serializeBackup,
  type Holding,
  type Valuation,
} from '../domain';
import { makeSyntheticBackupData } from '../domain/backup/test-fixtures';
import {
  listValuations,
  openCapitalDb,
  SCHEMA_VERSION,
  StorageUnavailableError,
  type CapitalDatabase,
} from '../storage';
import {
  CapitalProvider,
  useAppStatus,
  useAssetClasses,
  useBudgetCategories,
  useBudgetSettings,
  useCapitalService,
  useHoldings,
  useImportBatches,
  usePlanEntries,
  usePortfolioSnapshot,
  useToday,
  useTransactions,
  useValuations,
} from './CapitalProvider';
import type { CapitalService } from './capitalService';

const { originalOpenCapitalDb, originalListValuations } = vi.hoisted(() => ({
  originalOpenCapitalDb: {
    fn: undefined as typeof openCapitalDb | undefined,
  },
  originalListValuations: {
    fn: undefined as typeof listValuations | undefined,
  },
}));

vi.mock('../storage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../storage')>();
  originalOpenCapitalDb.fn = actual.openCapitalDb;
  originalListValuations.fn = actual.listValuations;
  return {
    ...actual,
    openCapitalDb: vi.fn((...args: Parameters<typeof actual.openCapitalDb>) =>
      actual.openCapitalDb(...args),
    ),
    listValuations: vi.fn((...args: Parameters<typeof actual.listValuations>) =>
      actual.listValuations(...args),
    ),
  };
});

function deleteDb(name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve();
  });
}

function Probe({ onService }: { onService?: (service: CapitalService) => void }): JSX.Element {
  const status = useAppStatus();
  const classes = useAssetClasses();
  const holdings = useHoldings();

  return (
    <div>
      <span data-testid="status">
        {status.state === 'error' ? `error:${status.reason}` : status.state}
      </span>
      <span data-testid="classes">
        {classes === undefined ? 'loading' : classes.map((c) => c.name).join(',')}
      </span>
      <span data-testid="holdings">
        {holdings === undefined ? 'loading' : holdings.map((h) => h.name).join(',')}
      </span>
      {status.state === 'ready' && onService ? <ServiceBridge onService={onService} /> : null}
    </div>
  );
}

function ServiceBridge({ onService }: { onService: (service: CapitalService) => void }): null {
  const service = useCapitalService();
  onService(service);
  return null;
}

describe('CapitalProvider', () => {
  const createdDbs: string[] = [];

  function nextDbName(): string {
    const name = `capital-test-${crypto.randomUUID()}`;
    createdDbs.push(name);
    return name;
  }

  beforeEach(() => {
    vi.mocked(openCapitalDb).mockReset();
    vi.mocked(openCapitalDb).mockImplementation((...args) => {
      if (!originalOpenCapitalDb.fn) {
        throw new Error('Original openCapitalDb not initialized');
      }
      return originalOpenCapitalDb.fn(...args);
    });
    vi.mocked(listValuations).mockReset();
    vi.mocked(listValuations).mockImplementation((...args) => {
      if (!originalListValuations.fn) {
        throw new Error('Original listValuations not initialized');
      }
      return originalListValuations.fn(...args);
    });
  });

  afterEach(async () => {
    cleanup();
    while (createdDbs.length > 0) {
      const name = createdDbs.pop()!;
      await deleteDb(name);
    }
  });

  it('transitions from loading to ready and seeds 4 default asset classes', async () => {
    const dbName = nextDbName();

    render(
      <CapitalProvider dbName={dbName}>
        <Probe />
      </CapitalProvider>,
    );

    expect(screen.getByTestId('status')).toHaveTextContent('loading');

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('ready');
      expect(screen.getByTestId('classes')).toHaveTextContent('Akcje,Obligacje,Krypto,Gotówka');
    });
  });

  it('reports error/storageUnavailable when openCapitalDb throws StorageUnavailableError', async () => {
    vi.mocked(openCapitalDb).mockRejectedValueOnce(new StorageUnavailableError());
    const dbName = nextDbName();

    render(
      <CapitalProvider dbName={dbName}>
        <Probe />
      </CapitalProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('error:storageUnavailable');
    });
  });

  it('reports error/unknown when initialization throws an unexpected error', async () => {
    vi.mocked(openCapitalDb).mockRejectedValueOnce(new Error('unexpected failure'));
    const dbName = nextDbName();

    render(
      <CapitalProvider dbName={dbName}>
        <Probe />
      </CapitalProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('error:unknown');
    });
  });

  it('re-renders useAssetClasses and useHoldings after commands via useCapitalService', async () => {
    const dbName = nextDbName();
    let capturedService: CapitalService | undefined;

    render(
      <CapitalProvider dbName={dbName}>
        <Probe
          onService={(service) => {
            capturedService = service;
          }}
        />
      </CapitalProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('ready');
      expect(screen.getByTestId('classes')).toHaveTextContent('Akcje,Obligacje,Krypto,Gotówka');
    });

    expect(capturedService).toBeDefined();

    await act(async () => {
      const created = await capturedService!.createAssetClass({ name: 'ETF', color: '#123456' });
      expect(created.ok).toBe(true);
      if (created.ok) {
        const holding = await capturedService!.createHolding({
          assetClassId: created.value.id,
          name: 'VWCE',
        });
        expect(holding.ok).toBe(true);
      }
    });

    await waitFor(() => {
      expect(screen.getByTestId('classes')).toHaveTextContent('Akcje,Obligacje,Krypto,Gotówka,ETF');
      expect(screen.getByTestId('holdings')).toHaveTextContent('VWCE');
    });
  });

  it('shows both classes when two createAssetClass commands run concurrently without await', async () => {
    const dbName = nextDbName();
    let capturedService: CapitalService | undefined;

    render(
      <CapitalProvider dbName={dbName}>
        <Probe
          onService={(service) => {
            capturedService = service;
          }}
        />
      </CapitalProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('classes')).toHaveTextContent('Akcje,Obligacje,Krypto,Gotówka');
    });

    await act(async () => {
      const p1 = capturedService!.createAssetClass({ name: 'Surowce', color: '#111111' });
      const p2 = capturedService!.createAssetClass({ name: 'Nieruchomości', color: '#222222' });
      const [r1, r2] = await Promise.all([p1, p2]);
      expect(r1.ok).toBe(true);
      expect(r2.ok).toBe(true);
    });

    await waitFor(() => {
      const text = screen.getByTestId('classes').textContent ?? '';
      expect(text).toContain('Surowce');
      expect(text).toContain('Nieruchomości');
    });
  });

  it('handles StrictMode with 4 seeded classes, closes stale connection, and logs no console errors', async () => {
    const dbName = nextDbName();
    const closeSpies: Array<ReturnType<typeof vi.spyOn>> = [];
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    vi.mocked(openCapitalDb).mockImplementation(async (...args) => {
      const db: CapitalDatabase = await originalOpenCapitalDb.fn!(...args);
      closeSpies.push(vi.spyOn(db, 'close'));
      return db;
    });

    try {
      const { unmount } = render(
        <StrictMode>
          <CapitalProvider dbName={dbName}>
            <Probe />
          </CapitalProvider>
        </StrictMode>,
      );

      await waitFor(() => {
        expect(screen.getByTestId('status')).toHaveTextContent('ready');
        expect(screen.getByTestId('classes')).toHaveTextContent('Akcje,Obligacje,Krypto,Gotówka');
      });

      expect(closeSpies.length).toBeGreaterThanOrEqual(1);
      if (closeSpies.length > 1) {
        expect(closeSpies[0]).toHaveBeenCalledTimes(1);
      }

      unmount();

      for (const spy of closeSpies) {
        expect(spy).toHaveBeenCalled();
      }
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('throws from useCapitalService when status is not ready', () => {
    const dbName = nextDbName();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    function UnsafeConsumer(): JSX.Element {
      useCapitalService();
      return <div />;
    }

    try {
      expect(() =>
        render(
          <CapitalProvider dbName={dbName}>
            <UnsafeConsumer />
          </CapitalProvider>,
        ),
      ).toThrow();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('re-renders useValuations after addValuation, updateValuation, and deleteValuation via context service', async () => {
    const dbName = nextDbName();
    let capturedService: CapitalService | undefined;

    function ValuationProbe({ holdingId }: { holdingId?: string }): JSX.Element {
      const status = useAppStatus();
      const valuations = useValuations(holdingId ? { holdingId } : undefined);
      const today = useToday();
      return (
        <div>
          <span data-testid="status">{status.state}</span>
          <span data-testid="today">{today}</span>
          <span data-testid="valuations">
            {valuations === undefined
              ? 'loading'
              : valuations.map((v) => `${v.date}:${v.amountMinor}`).join(',')}
          </span>
          {status.state === 'ready' ? (
            <ServiceBridge
              onService={(service) => {
                capturedService = service;
              }}
            />
          ) : null}
        </div>
      );
    }

    const providerDeps = { today: () => '2026-12-19' };

    const { rerender } = render(
      <CapitalProvider dbName={dbName} deps={providerDeps}>
        <ValuationProbe />
      </CapitalProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('ready');
    });
    expect(screen.getByTestId('today')).toHaveTextContent('2026-12-19');

    let holdingId = '';
    await act(async () => {
      const [cls] = await capturedService!.listAssetClasses();
      const holding = await capturedService!.createHolding({
        assetClassId: cls!.id,
        name: 'Lokata',
      });
      expect(holding.ok).toBe(true);
      if (holding.ok) {
        holdingId = holding.value.id;
      }
    });

    rerender(
      <CapitalProvider dbName={dbName} deps={providerDeps}>
        <ValuationProbe holdingId={holdingId} />
      </CapitalProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('valuations')).toHaveTextContent('');
    });

    let valuationId = '';
    await act(async () => {
      const added = await capturedService!.addValuation(holdingId, {
        date: '2026-12-19',
        amountMinor: 150000,
      });
      expect(added.ok).toBe(true);
      if (added.ok) {
        valuationId = added.value.id;
      }
    });

    await waitFor(() => {
      expect(screen.getByTestId('valuations')).toHaveTextContent('2026-12-19:150000');
    });

    await act(async () => {
      const updated = await capturedService!.updateValuation(valuationId, {
        date: '2026-12-18',
        amountMinor: 120000,
      });
      expect(updated.ok).toBe(true);
    });

    await waitFor(() => {
      expect(screen.getByTestId('valuations')).toHaveTextContent('2026-12-18:120000');
    });

    await act(async () => {
      await capturedService!.deleteValuation(valuationId);
    });

    await waitFor(() => {
      expect(screen.getByTestId('valuations')).toHaveTextContent('');
    });
  });

  it('returns undefined before loading new holding valuations when holdingId changes (Review Focus 3)', async () => {
    const dbName = nextDbName();
    let capturedService: CapitalService | undefined;
    const snapshots: Array<{ holdingId: string; valuations: Valuation[] | undefined }> = [];

    function SwitchProbe({ holdingId }: { holdingId: string }): JSX.Element {
      const status = useAppStatus();
      const valuations = useValuations({ holdingId });
      snapshots.push({ holdingId, valuations });
      return (
        <div>
          <span data-testid="status">{status.state}</span>
          <span data-testid="valuations">
            {valuations === undefined
              ? 'loading'
              : valuations.map((v) => `${v.holdingId}:${v.amountMinor}`).join(',')}
          </span>
          {status.state === 'ready' ? (
            <ServiceBridge
              onService={(service) => {
                capturedService = service;
              }}
            />
          ) : null}
        </div>
      );
    }

    const providerDeps = { today: () => '2026-12-19' };

    const { rerender } = render(
      <CapitalProvider dbName={dbName} deps={providerDeps}>
        <SwitchProbe holdingId="placeholder" />
      </CapitalProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('ready');
    });

    let holdingA = '';
    let holdingB = '';
    await act(async () => {
      const [cls] = await capturedService!.listAssetClasses();
      const resA = await capturedService!.createHolding({
        assetClassId: cls!.id,
        name: 'Pozycja A',
      });
      const resB = await capturedService!.createHolding({
        assetClassId: cls!.id,
        name: 'Pozycja B',
      });
      if (!resA.ok || !resB.ok) throw new Error('Expected holdings');
      holdingA = resA.value.id;
      holdingB = resB.value.id;
      await capturedService!.addValuation(holdingA, { date: '2026-12-10', amountMinor: 11100 });
      await capturedService!.addValuation(holdingB, { date: '2026-12-11', amountMinor: 22200 });
    });

    rerender(
      <CapitalProvider dbName={dbName} deps={providerDeps}>
        <SwitchProbe holdingId={holdingA} />
      </CapitalProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('valuations')).toHaveTextContent(`${holdingA}:11100`);
    });

    const beforeSwitchIndex = snapshots.length;

    rerender(
      <CapitalProvider dbName={dbName} deps={providerDeps}>
        <SwitchProbe holdingId={holdingB} />
      </CapitalProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('valuations')).toHaveTextContent(`${holdingB}:22200`);
    });

    const afterSwitch = snapshots.slice(beforeSwitchIndex).filter((s) => s.holdingId === holdingB);
    expect(afterSwitch.length).toBeGreaterThanOrEqual(2);
    expect(afterSwitch[0]?.valuations).toBeUndefined();
    for (const entry of afterSwitch) {
      if (entry.valuations !== undefined) {
        expect(entry.valuations.every((v) => v.holdingId === holdingB)).toBe(true);
      }
    }
    expect(afterSwitch[afterSwitch.length - 1]?.valuations).toHaveLength(1);
    expect(afterSwitch[afterSwitch.length - 1]?.valuations?.[0]?.amountMinor).toBe(22200);
  });

  it('re-renders usePortfolioSnapshot after addValuation and calls listValuations once without holdingId', async () => {
    const dbName = nextDbName();
    let capturedService: CapitalService | undefined;

    function SnapshotProbe(): JSX.Element {
      const status = useAppStatus();
      const snapshotState = usePortfolioSnapshot();
      return (
        <div>
          <span data-testid="status">{status.state}</span>
          <span data-testid="total">
            {snapshotState.state === 'ready'
              ? String(snapshotState.snapshot.totalMinor)
              : snapshotState.state}
          </span>
          {status.state === 'ready' ? (
            <ServiceBridge
              onService={(service) => {
                capturedService = service;
              }}
            />
          ) : null}
        </div>
      );
    }

    render(
      <CapitalProvider dbName={dbName} deps={{ today: () => '2026-12-19' }}>
        <SnapshotProbe />
      </CapitalProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('ready');
      expect(screen.getByTestId('total')).toHaveTextContent('0');
    });

    expect(listValuations).toHaveBeenCalledTimes(1);
    expect(vi.mocked(listValuations).mock.calls[0]?.[1]).toBeUndefined();

    vi.mocked(listValuations).mockClear();

    await act(async () => {
      const [cls] = await capturedService!.listAssetClasses();
      const holding = await capturedService!.createHolding({
        assetClassId: cls!.id,
        name: 'ETF Global',
      });
      expect(holding.ok).toBe(true);
      if (holding.ok) {
        const added = await capturedService!.addValuation(holding.value.id, {
          date: '2026-12-19',
          amountMinor: 125000,
        });
        expect(added.ok).toBe(true);
      }
    });

    await waitFor(() => {
      expect(screen.getByTestId('total')).toHaveTextContent('125000');
    });

    for (const call of vi.mocked(listValuations).mock.calls) {
      expect(call[1]).toBeUndefined();
    }
  });

  it('re-renders useHoldings after importBackup through context service', async () => {
    const dbName = nextDbName();
    let capturedService: CapitalService | undefined;

    function HoldingsProbe(): JSX.Element {
      const status = useAppStatus();
      const holdings = useHoldings();
      return (
        <div>
          <span data-testid="status">{status.state}</span>
          <span data-testid="holdings">
            {holdings === undefined ? 'loading' : holdings.map((h) => h.name).join(',')}
          </span>
          {status.state === 'ready' ? (
            <ServiceBridge
              onService={(service) => {
                capturedService = service;
              }}
            />
          ) : null}
        </div>
      );
    }

    render(
      <CapitalProvider dbName={dbName}>
        <HoldingsProbe />
      </CapitalProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('ready');
      expect(screen.getByTestId('holdings')).toHaveTextContent('');
    });

    const parsed = parseBackup(
      serializeBackup(makeSyntheticBackupData(), '2026-12-20T10:00:00.000Z'),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    await act(async () => {
      await capturedService!.importBackup(parsed.value);
    });

    await waitFor(() => {
      expect(screen.getByTestId('holdings')).toHaveTextContent('Fundusz A,Lokata B');
    });
  });

  it('reports error/outdated when another connection upgrades the database version (A2)', async () => {
    const dbName = nextDbName();

    render(
      <CapitalProvider dbName={dbName}>
        <Probe />
      </CapitalProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('ready');
    });

    const upgradeRequest = globalThis.indexedDB.open(dbName, SCHEMA_VERSION + 1);
    const upgradedDb = await new Promise<IDBDatabase>((resolve, reject) => {
      upgradeRequest.onblocked = () => reject(new Error('Upgrade should not stay blocked'));
      upgradeRequest.onerror = () => reject(upgradeRequest.error);
      upgradeRequest.onsuccess = () => resolve(upgradeRequest.result);
    });
    upgradedDb.close();

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('error:outdated');
    });
  });

  it('returns { state: "error" } from usePortfolioSnapshot without console.error when listValuations rejects (A3)', async () => {
    const dbName = nextDbName();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(listValuations).mockRejectedValueOnce(new Error('read failed'));

    function SnapshotErrorProbe(): JSX.Element {
      const snapshotState = usePortfolioSnapshot();
      return <span data-testid="snapshot-state">{snapshotState.state}</span>;
    }

    try {
      render(
        <CapitalProvider dbName={dbName}>
          <SnapshotErrorProbe />
        </CapitalProvider>,
      );

      await waitFor(() => {
        expect(screen.getByTestId('snapshot-state')).toHaveTextContent('error');
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('returns undefined before loading new holdings when assetClassId changes in useHoldings (A4)', async () => {
    const dbName = nextDbName();
    let capturedService: CapitalService | undefined;
    const snapshots: Array<{ assetClassId: string; holdings: Holding[] | undefined }> = [];

    function SwitchHoldingsProbe({ assetClassId }: { assetClassId: string }): JSX.Element {
      const status = useAppStatus();
      const holdings = useHoldings({ assetClassId });
      snapshots.push({ assetClassId, holdings });
      return (
        <div>
          <span data-testid="status">{status.state}</span>
          <span data-testid="holdings">
            {holdings === undefined ? 'loading' : holdings.map((h) => h.name).join(',')}
          </span>
          {status.state === 'ready' ? (
            <ServiceBridge
              onService={(service) => {
                capturedService = service;
              }}
            />
          ) : null}
        </div>
      );
    }

    const { rerender } = render(
      <CapitalProvider dbName={dbName}>
        <SwitchHoldingsProbe assetClassId="placeholder" />
      </CapitalProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('ready');
    });

    let classA = '';
    let classB = '';
    await act(async () => {
      const classes = await capturedService!.listAssetClasses();
      classA = classes[0]!.id;
      classB = classes[1]!.id;
      await capturedService!.createHolding({ assetClassId: classA, name: 'Pozycja A' });
      await capturedService!.createHolding({ assetClassId: classB, name: 'Pozycja B' });
    });

    rerender(
      <CapitalProvider dbName={dbName}>
        <SwitchHoldingsProbe assetClassId={classA} />
      </CapitalProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('holdings')).toHaveTextContent('Pozycja A');
    });

    const beforeSwitchIndex = snapshots.length;

    rerender(
      <CapitalProvider dbName={dbName}>
        <SwitchHoldingsProbe assetClassId={classB} />
      </CapitalProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('holdings')).toHaveTextContent('Pozycja B');
    });

    const afterSwitch = snapshots.slice(beforeSwitchIndex).filter((s) => s.assetClassId === classB);
    expect(afterSwitch.length).toBeGreaterThanOrEqual(2);
    expect(afterSwitch[0]?.holdings).toBeUndefined();
    for (const entry of afterSwitch) {
      if (entry.holdings !== undefined) {
        expect(entry.holdings.every((h) => h.assetClassId === classB)).toBe(true);
      }
    }
    expect(afterSwitch[afterSwitch.length - 1]?.holdings?.map((h) => h.name)).toEqual([
      'Pozycja B',
    ]);
  });

  it('re-renders useBudgetCategories and useBudgetSettings after budget commands', async () => {
    const dbName = nextDbName();
    let capturedService: CapitalService | undefined;

    function BudgetProbe(): JSX.Element {
      const categories = useBudgetCategories();
      const settings = useBudgetSettings();
      return (
        <div>
          <span data-testid="budget-categories">
            {categories === undefined ? 'loading' : categories.map((c) => c.name).join(',')}
          </span>
          <span data-testid="budget-mode">{settings?.savingsRateMode ?? 'loading'}</span>
        </div>
      );
    }

    render(
      <CapitalProvider dbName={dbName}>
        <Probe
          onService={(service) => {
            capturedService = service;
          }}
        />
        <BudgetProbe />
      </CapitalProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('budget-categories')).toHaveTextContent('');
      expect(screen.getByTestId('budget-categories')).not.toHaveTextContent('loading');
      expect(screen.getByTestId('budget-mode')).toHaveTextContent('allocated');
    });

    await act(async () => {
      const created = await capturedService!.createBudgetCategory({
        kind: 'expense',
        name: 'Wydatek B',
      });
      expect(created.ok).toBe(true);
      const settings = await capturedService!.getBudgetSettings();
      const saved = await capturedService!.updateBudgetSettings({
        ...settings,
        savingsRateMode: 'notSpent',
      });
      expect(saved.ok).toBe(true);
    });

    await waitFor(() => {
      expect(screen.getByTestId('budget-categories')).toHaveTextContent('Wydatek B');
      expect(screen.getByTestId('budget-mode')).toHaveTextContent('notSpent');
    });
  });

  it('re-renders usePlanEntries after setPlanAmount', async () => {
    const dbName = nextDbName();
    let capturedService: CapitalService | undefined;

    function PlanProbe(): JSX.Element {
      const entries = usePlanEntries(2026);
      return (
        <span data-testid="plan">
          {entries === undefined ? 'loading' : entries.map((e) => e.amountMinor).join(',')}
        </span>
      );
    }

    render(
      <CapitalProvider dbName={dbName}>
        <Probe
          onService={(service) => {
            capturedService = service;
          }}
        />
        <PlanProbe />
      </CapitalProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('ready');
      expect(screen.getByTestId('plan')).not.toHaveTextContent('loading');
    });

    await act(async () => {
      const cat = await capturedService!.createBudgetCategory({ kind: 'income', name: 'Wpływ A' });
      if (!cat.ok) throw new Error('setup');
      const saved = await capturedService!.setPlanAmount(cat.value.id, '2026-03', 12_345);
      expect(saved.ok).toBe(true);
    });

    await waitFor(() => {
      expect(screen.getByTestId('plan')).toHaveTextContent('12345');
    });
  });

  it('re-renders useTransactions after addTransaction and deleteTransaction', async () => {
    const dbName = nextDbName();
    let capturedService: CapitalService | undefined;

    function TxProbe(): JSX.Element {
      const items = useTransactions();
      return (
        <span data-testid="tx">{items === undefined ? 'loading' : `count:${items.length}`}</span>
      );
    }

    render(
      <CapitalProvider dbName={dbName}>
        <Probe
          onService={(service) => {
            capturedService = service;
          }}
        />
        <TxProbe />
      </CapitalProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('tx')).toHaveTextContent('count:0');
    });

    let txId = '';
    await act(async () => {
      const cat = await capturedService!.createBudgetCategory({ kind: 'income', name: 'Wpływ A' });
      if (!cat.ok) throw new Error('setup');
      const tx = await capturedService!.addTransaction({
        date: '2026-12-10',
        kind: 'income',
        categoryId: cat.value.id,
        amountMinor: 100,
      });
      if (!tx.ok) throw new Error('setup');
      txId = tx.value.id;
    });
    await waitFor(() => {
      expect(screen.getByTestId('tx')).toHaveTextContent('count:1');
    });

    await act(async () => {
      await capturedService!.deleteTransaction(txId);
    });
    await waitFor(() => {
      expect(screen.getByTestId('tx')).toHaveTextContent('count:0');
    });
  });

  it('refreshes after a deletion and stays put when the item is in use', async () => {
    const dbName = nextDbName();
    let capturedService: CapitalService | undefined;
    const seen: unknown[] = [];

    function CategoryProbe(): JSX.Element {
      const items = useBudgetCategories();
      useEffect(() => {
        seen.push(items);
      }, [items]);
      return <span data-testid="cat">{items === undefined ? 'loading' : items.length}</span>;
    }

    render(
      <CapitalProvider dbName={dbName}>
        <Probe
          onService={(service) => {
            capturedService = service;
          }}
        />
        <CategoryProbe />
      </CapitalProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('cat')).toHaveTextContent('0'));

    let freeId = '';
    let usedId = '';
    await act(async () => {
      const free = await capturedService!.createBudgetCategory({ kind: 'income', name: 'A' });
      const used = await capturedService!.createBudgetCategory({ kind: 'income', name: 'B' });
      if (!free.ok || !used.ok) throw new Error('setup');
      freeId = free.value.id;
      usedId = used.value.id;
      await capturedService!.addTransaction({
        date: '2026-03-01',
        kind: 'income',
        categoryId: usedId,
        amountMinor: 100,
      });
    });
    await waitFor(() => expect(screen.getByTestId('cat')).toHaveTextContent('2'));

    const before = seen.length;
    await act(async () => {
      expect((await capturedService!.deleteBudgetCategory(usedId)).status).toBe('inUse');
    });
    expect(seen).toHaveLength(before);

    await act(async () => {
      expect((await capturedService!.deleteBudgetCategory(freeId)).status).toBe('deleted');
    });
    await waitFor(() => expect(screen.getByTestId('cat')).toHaveTextContent('1'));
  });

  it('re-renders transactions, categories and import batches after commitTransactionImport and undoImportBatch', async () => {
    const dbName = nextDbName();
    let capturedService: CapitalService | undefined;

    function ImportProbe(): JSX.Element {
      const items = useTransactions();
      const categories = useBudgetCategories();
      const batches = useImportBatches();
      return (
        <span data-testid="import">
          {items === undefined || categories === undefined || batches === undefined
            ? 'loading'
            : `tx:${items.length} cat:${categories.length} batches:${batches.length}`}
        </span>
      );
    }

    render(
      <CapitalProvider dbName={dbName}>
        <Probe
          onService={(service) => {
            capturedService = service;
          }}
        />
        <ImportProbe />
      </CapitalProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('import')).toHaveTextContent('tx:0 cat:0 batches:0');
    });

    let batchId = '';
    await act(async () => {
      const report = buildTransactionImport({
        sheet: {
          name: 'Arkusz',
          rows: [
            ['Data', 'Typ', 'Kategoria', 'Kwota'],
            ['2026-12-10', 'Wpływ', 'Wpływ A', 100],
          ],
        },
        mapping: { headerRow: 0, columns: { date: 0, kind: 1, category: 2, amount: 3 } },
        resolutions: new Map(),
        categories: [],
        transactions: [],
      });
      const result = await capturedService!.commitTransactionImport({
        report,
        resolutions: new Map(),
        source: 'csv',
        fileName: 'eksport.csv',
        backupRef: 'capital-backup-2026-12-10.json',
        skipDuplicates: true,
      });
      if (!result.ok) throw new Error('commit');
      batchId = result.value.id;
    });
    await waitFor(() => {
      expect(screen.getByTestId('import')).toHaveTextContent('tx:1 cat:1 batches:1');
    });

    await act(async () => {
      await capturedService!.undoImportBatch(batchId);
    });
    await waitFor(() => {
      expect(screen.getByTestId('import')).toHaveTextContent('tx:0 cat:0 batches:0');
    });
  });

  it('re-renders useBudgetCategories after setBudgetCategoryLink', async () => {
    const dbName = nextDbName();
    let capturedService: CapitalService | undefined;

    function LinkProbe(): JSX.Element {
      const items = useBudgetCategories();
      const linked = items?.[0]?.linkedAssetClassId;
      return <span data-testid="link">{items === undefined ? 'loading' : (linked ?? 'none')}</span>;
    }

    render(
      <CapitalProvider dbName={dbName}>
        <Probe
          onService={(service) => {
            capturedService = service;
          }}
        />
        <LinkProbe />
      </CapitalProvider>,
    );

    await waitFor(() => {
      expect(capturedService).toBeDefined();
    });
    let classId = '';
    await act(async () => {
      const cat = await capturedService!.createBudgetCategory({
        kind: 'savings',
        name: 'Oszczędność C',
      });
      if (!cat.ok) throw new Error('setup');
      classId = (await capturedService!.listAssetClasses())[0]!.id;
      await capturedService!.setBudgetCategoryLink(cat.value.id, { assetClassId: classId });
    });

    await waitFor(() => {
      expect(screen.getByTestId('link')).toHaveTextContent(classId);
    });
  });
});
