import 'fake-indexeddb/auto';
import { StrictMode, type JSX } from 'react';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openCapitalDb, StorageUnavailableError, type CapitalDatabase } from '../storage';
import {
  CapitalProvider,
  useAppStatus,
  useAssetClasses,
  useCapitalService,
  useHoldings,
} from './CapitalProvider';
import type { CapitalService } from './capitalService';

const { originalOpenCapitalDb } = vi.hoisted(() => ({
  originalOpenCapitalDb: {
    fn: undefined as typeof openCapitalDb | undefined,
  },
}));

vi.mock('../storage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../storage')>();
  originalOpenCapitalDb.fn = actual.openCapitalDb;
  return {
    ...actual,
    openCapitalDb: vi.fn((...args: Parameters<typeof actual.openCapitalDb>) =>
      actual.openCapitalDb(...args),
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
});
