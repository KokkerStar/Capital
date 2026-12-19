import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type JSX,
  type ReactNode,
} from 'react';
import type { AssetClass, Holding } from '../domain';
import {
  ensureSeeded,
  openCapitalDb,
  StorageUnavailableError,
  type CapitalDatabase,
} from '../storage';
import {
  createCapitalService,
  resolveAppDeps,
  type AppDeps,
  type CapitalService,
} from './capitalService';

export type AppStatus =
  | { state: 'loading' }
  | { state: 'ready' }
  | { state: 'error'; reason: 'storageUnavailable' | 'unknown' };

interface CapitalContextValue {
  status: AppStatus;
  service: CapitalService | null;
  version: number;
}

const CapitalContext = createContext<CapitalContextValue | null>(null);

function useCapitalContext(): CapitalContextValue {
  const ctx = useContext(CapitalContext);
  if (!ctx) {
    throw new Error('Capital hooks must be used within CapitalProvider');
  }
  return ctx;
}

export function CapitalProvider({
  children,
  dbName,
  deps,
}: {
  children: ReactNode;
  dbName?: string;
  deps?: Partial<AppDeps>;
}): JSX.Element {
  const [status, setStatus] = useState<AppStatus>({ state: 'loading' });
  const [rawService, setRawService] = useState<CapitalService | null>(null);
  const [version, setVersion] = useState(0);

  const nowDep = deps?.now;
  const newIdDep = deps?.newId;
  const resolvedDeps = useMemo(
    () => resolveAppDeps({ now: nowDep, newId: newIdDep }),
    [nowDep, newIdDep],
  );

  useEffect(() => {
    let disposed = false;
    let openedDb: CapitalDatabase | undefined;

    setStatus({ state: 'loading' });
    setRawService(null);

    async function init(): Promise<void> {
      try {
        const db = await openCapitalDb(dbName !== undefined ? { name: dbName } : undefined);
        if (disposed) {
          db.close();
          return;
        }
        openedDb = db;
        await ensureSeeded(db, resolvedDeps);
        if (disposed) {
          db.close();
          openedDb = undefined;
          return;
        }
        setRawService(createCapitalService(db, resolvedDeps));
        setStatus({ state: 'ready' });
      } catch (error) {
        if (disposed) {
          return;
        }
        if (error instanceof StorageUnavailableError) {
          setStatus({ state: 'error', reason: 'storageUnavailable' });
        } else {
          setStatus({ state: 'error', reason: 'unknown' });
        }
      }
    }

    void init();

    return () => {
      disposed = true;
      openedDb?.close();
      openedDb = undefined;
    };
  }, [dbName, resolvedDeps]);

  const service = useMemo<CapitalService | null>(() => {
    if (!rawService) {
      return null;
    }
    const bump = (): void => {
      setVersion((v) => v + 1);
    };

    return {
      listAssetClasses: (opts) => rawService.listAssetClasses(opts),
      listHoldings: (opts) => rawService.listHoldings(opts),
      async createAssetClass(input) {
        const result = await rawService.createAssetClass(input);
        if (result.ok) {
          bump();
        }
        return result;
      },
      async updateAssetClass(id, input) {
        const result = await rawService.updateAssetClass(id, input);
        if (result.ok) {
          bump();
        }
        return result;
      },
      async setAssetClassArchived(id, archived) {
        const result = await rawService.setAssetClassArchived(id, archived);
        bump();
        return result;
      },
      async createHolding(input) {
        const result = await rawService.createHolding(input);
        if (result.ok) {
          bump();
        }
        return result;
      },
      async updateHolding(id, input) {
        const result = await rawService.updateHolding(id, input);
        if (result.ok) {
          bump();
        }
        return result;
      },
      async setHoldingArchived(id, archived) {
        const result = await rawService.setHoldingArchived(id, archived);
        bump();
        return result;
      },
    };
  }, [rawService]);

  const value = useMemo<CapitalContextValue>(
    () => ({ status, service, version }),
    [status, service, version],
  );

  return <CapitalContext.Provider value={value}>{children}</CapitalContext.Provider>;
}

export function useAppStatus(): AppStatus {
  return useCapitalContext().status;
}

export function useCapitalService(): CapitalService {
  const { status, service } = useCapitalContext();
  if (status.state !== 'ready' || !service) {
    throw new Error('CapitalService is not ready yet');
  }
  return service;
}

export function useAssetClasses(opts?: { includeArchived?: boolean }): AssetClass[] | undefined {
  const { service, version } = useCapitalContext();
  const includeArchived = opts?.includeArchived ?? false;
  const [items, setItems] = useState<AssetClass[] | undefined>(undefined);

  useEffect(() => {
    if (!service) {
      return;
    }
    let cancelled = false;
    service
      .listAssetClasses({ includeArchived })
      .then((result) => {
        if (!cancelled) {
          setItems(result);
        }
      })
      .catch(() => {
        // Błąd po unieważnieniu efektu (np. zamknięta baza przy odmontowaniu).
      });
    return () => {
      cancelled = true;
    };
  }, [service, version, includeArchived]);

  return service ? items : undefined;
}

export function useHoldings(opts?: {
  assetClassId?: string;
  includeArchived?: boolean;
}): Holding[] | undefined {
  const { service, version } = useCapitalContext();
  const assetClassId = opts?.assetClassId;
  const includeArchived = opts?.includeArchived ?? false;
  const [items, setItems] = useState<Holding[] | undefined>(undefined);

  useEffect(() => {
    if (!service) {
      return;
    }
    let cancelled = false;
    const queryOpts =
      assetClassId !== undefined ? { assetClassId, includeArchived } : { includeArchived };
    service
      .listHoldings(queryOpts)
      .then((result) => {
        if (!cancelled) {
          setItems(result);
        }
      })
      .catch(() => {
        // Błąd po unieważnieniu efektu (np. zamknięta baza przy odmontowaniu).
      });
    return () => {
      cancelled = true;
    };
  }, [service, version, assetClassId, includeArchived]);

  return service ? items : undefined;
}
