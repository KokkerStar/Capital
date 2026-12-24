import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type JSX,
  type ReactNode,
} from 'react';
import {
  buildCapitalHistory,
  buildPortfolioSnapshot,
  type AssetClass,
  type BudgetCategory,
  type BudgetPlanEntry,
  type BudgetSettings,
  type Holding,
  type ImportBatch,
  type IsoDate,
  type CapitalHistoryPoint,
  type PortfolioSnapshot,
  type Transaction,
  type Valuation,
} from '../domain';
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
  | { state: 'error'; reason: 'storageUnavailable' | 'outdated' | 'unknown' };

export type SnapshotState =
  | { state: 'loading' }
  | { state: 'ready'; snapshot: PortfolioSnapshot; history: CapitalHistoryPoint[] }
  | { state: 'error' };

interface CapitalContextValue {
  status: AppStatus;
  service: CapitalService | null;
  version: number;
  today: () => IsoDate;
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
  const todayDep = deps?.today;
  const resolvedDeps = useMemo(
    () => resolveAppDeps({ now: nowDep, newId: newIdDep, today: todayDep }),
    [nowDep, newIdDep, todayDep],
  );

  useEffect(() => {
    let disposed = false;
    let openedDb: CapitalDatabase | undefined;

    setStatus({ state: 'loading' });
    setRawService(null);

    async function init(): Promise<void> {
      try {
        const db = await openCapitalDb({
          ...(dbName !== undefined ? { name: dbName } : {}),
          onBlocking: () => {
            if (!disposed) {
              setStatus({ state: 'error', reason: 'outdated' });
            }
          },
        });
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
      listValuations: (opts) => rawService.listValuations(opts),
      getSettings: () => rawService.getSettings(),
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
      async addValuation(holdingId, input) {
        const result = await rawService.addValuation(holdingId, input);
        if (result.ok) {
          bump();
        }
        return result;
      },
      async updateValuation(id, input) {
        const result = await rawService.updateValuation(id, input);
        if (result.ok) {
          bump();
        }
        return result;
      },
      async deleteValuation(id) {
        await rawService.deleteValuation(id);
        bump();
      },
      listBudgetCategories: (opts) => rawService.listBudgetCategories(opts),
      getBudgetSettings: () => rawService.getBudgetSettings(),
      async createBudgetCategory(input) {
        const result = await rawService.createBudgetCategory(input);
        if (result.ok) {
          bump();
        }
        return result;
      },
      async renameBudgetCategory(id, name) {
        const result = await rawService.renameBudgetCategory(id, name);
        if (result.ok) {
          bump();
        }
        return result;
      },
      async setBudgetCategoryArchived(id, archived) {
        const result = await rawService.setBudgetCategoryArchived(id, archived);
        if (result.ok) {
          bump();
        }
        return result;
      },
      async setBudgetCategoryLink(id, link) {
        const result = await rawService.setBudgetCategoryLink(id, link);
        if (result.ok) {
          bump();
        }
        return result;
      },
      async moveBudgetCategory(id, direction) {
        await rawService.moveBudgetCategory(id, direction);
        bump();
      },
      async updateBudgetSettings(input) {
        const result = await rawService.updateBudgetSettings(input);
        if (result.ok) {
          bump();
        }
        return result;
      },
      listPlanEntries: (opts) => rawService.listPlanEntries(opts),
      async setPlanAmount(categoryId, month, amountMinor) {
        const result = await rawService.setPlanAmount(categoryId, month, amountMinor);
        if (result.ok) {
          bump();
        }
        return result;
      },
      listTransactions: (opts) => rawService.listTransactions(opts),
      async addTransaction(input) {
        const result = await rawService.addTransaction(input);
        if (result.ok) {
          bump();
        }
        return result;
      },
      async updateTransaction(id, input) {
        const result = await rawService.updateTransaction(id, input);
        if (result.ok) {
          bump();
        }
        return result;
      },
      async deleteTransaction(id) {
        await rawService.deleteTransaction(id);
        bump();
      },
      getBudgetCategoryUsage: (id) => rawService.getBudgetCategoryUsage(id),
      getHoldingUsage: (id) => rawService.getHoldingUsage(id),
      getAssetClassUsage: (id) => rawService.getAssetClassUsage(id),
      async deleteBudgetCategory(id) {
        const result = await rawService.deleteBudgetCategory(id);
        if (result.status === 'deleted') {
          bump();
        }
        return result;
      },
      async deleteHolding(id) {
        const result = await rawService.deleteHolding(id);
        if (result.status === 'deleted') {
          bump();
        }
        return result;
      },
      async deleteAssetClass(id) {
        const result = await rawService.deleteAssetClass(id);
        if (result.status === 'deleted') {
          bump();
        }
        return result;
      },
      exportBackup: () => rawService.exportBackup(),
      previewImport: (text) => rawService.previewImport(text),
      async importBackup(file) {
        await rawService.importBackup(file);
        bump();
      },
      async commitTransactionImport(input) {
        const result = await rawService.commitTransactionImport(input);
        if (result.ok) {
          bump();
        }
        return result;
      },
      async commitPlanImport(input) {
        const result = await rawService.commitPlanImport(input);
        if (result.ok) {
          bump();
        }
        return result;
      },
      async commitPlanProposal(input) {
        const result = await rawService.commitPlanProposal(input);
        if (result.ok) {
          bump();
        }
        return result;
      },
      async undoImportBatch(batchId) {
        const result = await rawService.undoImportBatch(batchId);
        if (result.ok) {
          bump();
        }
        return result;
      },
      listImportBatches: () => rawService.listImportBatches(),
    };
  }, [rawService]);

  const value = useMemo<CapitalContextValue>(
    () => ({ status, service, version, today: resolvedDeps.today }),
    [status, service, version, resolvedDeps.today],
  );

  return <CapitalContext.Provider value={value}>{children}</CapitalContext.Provider>;
}

export function useAppStatus(): AppStatus {
  return useCapitalContext().status;
}

export function useToday(): IsoDate {
  return useCapitalContext().today();
}

export function useCapitalService(): CapitalService {
  const { status, service } = useCapitalContext();
  if (status.state !== 'ready' || !service) {
    throw new Error('CapitalService is not ready yet');
  }
  return service;
}

interface AssetClassesQueryState {
  service: CapitalService;
  includeArchived: boolean;
  items: AssetClass[];
}

export function useAssetClasses(opts?: { includeArchived?: boolean }): AssetClass[] | undefined {
  const { service, version } = useCapitalContext();
  const includeArchived = opts?.includeArchived ?? false;
  const [state, setState] = useState<AssetClassesQueryState | undefined>(undefined);

  useEffect(() => {
    if (!service) {
      return;
    }
    setState((prev) =>
      prev && prev.service === service && prev.includeArchived === includeArchived
        ? prev
        : undefined,
    );
    let cancelled = false;
    service
      .listAssetClasses({ includeArchived })
      .then((result) => {
        if (!cancelled) {
          setState({ service, includeArchived, items: result });
        }
      })
      .catch(() => {
        // Błąd po unieważnieniu efektu (np. zamknięta baza przy odmontowaniu).
      });
    return () => {
      cancelled = true;
    };
  }, [service, version, includeArchived]);

  return service && state && state.service === service && state.includeArchived === includeArchived
    ? state.items
    : undefined;
}

interface HoldingsQueryState {
  service: CapitalService;
  assetClassId: string | undefined;
  includeArchived: boolean;
  items: Holding[];
}

export function useHoldings(opts?: {
  assetClassId?: string;
  includeArchived?: boolean;
}): Holding[] | undefined {
  const { service, version } = useCapitalContext();
  const assetClassId = opts?.assetClassId;
  const includeArchived = opts?.includeArchived ?? false;
  const [state, setState] = useState<HoldingsQueryState | undefined>(undefined);

  useEffect(() => {
    if (!service) {
      return;
    }
    setState((prev) =>
      prev &&
      prev.service === service &&
      prev.assetClassId === assetClassId &&
      prev.includeArchived === includeArchived
        ? prev
        : undefined,
    );
    let cancelled = false;
    const queryOpts =
      assetClassId !== undefined ? { assetClassId, includeArchived } : { includeArchived };
    service
      .listHoldings(queryOpts)
      .then((result) => {
        if (!cancelled) {
          setState({ service, assetClassId, includeArchived, items: result });
        }
      })
      .catch(() => {
        // Błąd po unieważnieniu efektu (np. zamknięta baza przy odmontowaniu).
      });
    return () => {
      cancelled = true;
    };
  }, [service, version, assetClassId, includeArchived]);

  return service &&
    state &&
    state.service === service &&
    state.assetClassId === assetClassId &&
    state.includeArchived === includeArchived
    ? state.items
    : undefined;
}

interface ValuationsQueryState {
  service: CapitalService;
  holdingId: string | undefined;
  items: Valuation[];
}

export function useValuations(opts?: { holdingId?: string }): Valuation[] | undefined {
  const { service, version } = useCapitalContext();
  const holdingId = opts?.holdingId;
  const [state, setState] = useState<ValuationsQueryState | undefined>(undefined);

  useEffect(() => {
    if (!service) {
      return;
    }
    setState((prev) =>
      prev && prev.service === service && prev.holdingId === holdingId ? prev : undefined,
    );
    let cancelled = false;
    const queryOpts = holdingId !== undefined ? { holdingId } : undefined;
    service
      .listValuations(queryOpts)
      .then((result) => {
        if (!cancelled) {
          setState({ service, holdingId, items: result });
        }
      })
      .catch(() => {
        // Błąd po unieważnieniu efektu (np. zamknięta baza przy odmontowaniu).
      });
    return () => {
      cancelled = true;
    };
  }, [service, version, holdingId]);

  return service && state && state.service === service && state.holdingId === holdingId
    ? state.items
    : undefined;
}

interface SnapshotQueryState {
  service: CapitalService;
  result: SnapshotState;
}

export function usePortfolioSnapshot(): SnapshotState {
  const { service, version } = useCapitalContext();
  const [state, setState] = useState<SnapshotQueryState | undefined>(undefined);

  useEffect(() => {
    if (!service) {
      return;
    }
    setState((prev) => (prev && prev.service === service ? prev : undefined));
    let cancelled = false;
    Promise.all([
      service.listAssetClasses({ includeArchived: true }),
      service.listHoldings({ includeArchived: true }),
      service.listValuations(),
      service.getSettings(),
    ])
      .then(([assetClasses, holdings, valuations, settings]) => {
        if (!cancelled) {
          const input = { assetClasses, holdings, valuations, currency: settings.baseCurrency };
          setState({
            service,
            result: {
              state: 'ready',
              snapshot: buildPortfolioSnapshot(input),
              history: buildCapitalHistory(input),
            },
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setState({ service, result: { state: 'error' } });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [service, version]);

  if (!service || !state || state.service !== service) {
    return { state: 'loading' };
  }
  return state.result;
}

interface BudgetCategoriesQueryState {
  service: CapitalService;
  includeArchived: boolean;
  items: BudgetCategory[];
}

export function useBudgetCategories(opts?: {
  includeArchived?: boolean;
}): BudgetCategory[] | undefined {
  const { service, version } = useCapitalContext();
  const includeArchived = opts?.includeArchived ?? false;
  const [state, setState] = useState<BudgetCategoriesQueryState | undefined>(undefined);

  useEffect(() => {
    if (!service) {
      return;
    }
    setState((prev) =>
      prev && prev.service === service && prev.includeArchived === includeArchived
        ? prev
        : undefined,
    );
    let cancelled = false;
    service
      .listBudgetCategories({ includeArchived })
      .then((result) => {
        if (!cancelled) {
          setState({ service, includeArchived, items: result });
        }
      })
      .catch(() => {
        // Błąd po unieważnieniu efektu (np. zamknięta baza przy odmontowaniu).
      });
    return () => {
      cancelled = true;
    };
  }, [service, version, includeArchived]);

  return service && state && state.service === service && state.includeArchived === includeArchived
    ? state.items
    : undefined;
}

interface BudgetSettingsQueryState {
  service: CapitalService;
  value: BudgetSettings;
}

export function useBudgetSettings(): BudgetSettings | undefined {
  const { service, version } = useCapitalContext();
  const [state, setState] = useState<BudgetSettingsQueryState | undefined>(undefined);

  useEffect(() => {
    if (!service) {
      return;
    }
    setState((prev) => (prev && prev.service === service ? prev : undefined));
    let cancelled = false;
    service
      .getBudgetSettings()
      .then((value) => {
        if (!cancelled) {
          setState({ service, value });
        }
      })
      .catch(() => {
        // Błąd po unieważnieniu efektu (np. zamknięta baza przy odmontowaniu).
      });
    return () => {
      cancelled = true;
    };
  }, [service, version]);

  return service && state && state.service === service ? state.value : undefined;
}

interface PlanEntriesQueryState {
  service: CapitalService;
  year: number;
  items: BudgetPlanEntry[];
}

export function usePlanEntries(year: number): BudgetPlanEntry[] | undefined {
  const { service, version } = useCapitalContext();
  const [state, setState] = useState<PlanEntriesQueryState | undefined>(undefined);

  useEffect(() => {
    if (!service) {
      return;
    }
    setState((prev) => (prev && prev.service === service && prev.year === year ? prev : undefined));
    let cancelled = false;
    service
      .listPlanEntries({ year })
      .then((result) => {
        if (!cancelled) {
          setState({ service, year, items: result });
        }
      })
      .catch(() => {
        // Błąd po unieważnieniu efektu (np. zamknięta baza przy odmontowaniu).
      });
    return () => {
      cancelled = true;
    };
  }, [service, version, year]);

  return service && state && state.service === service && state.year === year
    ? state.items
    : undefined;
}

interface TransactionsQueryState {
  service: CapitalService;
  to: IsoDate | undefined;
  items: Transaction[];
}

export function useTransactions(opts?: { to?: IsoDate }): Transaction[] | undefined {
  const { service, version } = useCapitalContext();
  const to = opts?.to;
  const [state, setState] = useState<TransactionsQueryState | undefined>(undefined);

  useEffect(() => {
    if (!service) {
      return;
    }
    setState((prev) => (prev && prev.service === service && prev.to === to ? prev : undefined));
    let cancelled = false;
    service
      .listTransactions(to !== undefined ? { to } : undefined)
      .then((result) => {
        if (!cancelled) {
          setState({ service, to, items: result });
        }
      })
      .catch(() => {
        // Błąd po unieważnieniu efektu (np. zamknięta baza przy odmontowaniu).
      });
    return () => {
      cancelled = true;
    };
  }, [service, version, to]);

  return service && state && state.service === service && state.to === to ? state.items : undefined;
}

interface ImportBatchesQueryState {
  service: CapitalService;
  items: ImportBatch[];
}

/** Paczki importu od najnowszej (T20); odświeżane po każdej mutacji. */
export function useImportBatches(): ImportBatch[] | undefined {
  const { service, version } = useCapitalContext();
  const [state, setState] = useState<ImportBatchesQueryState | undefined>(undefined);

  useEffect(() => {
    if (!service) {
      return;
    }
    let cancelled = false;
    service
      .listImportBatches()
      .then((items) => {
        if (!cancelled) {
          setState({ service, items });
        }
      })
      .catch(() => {
        // Błąd po unieważnieniu efektu (np. zamknięta baza przy odmontowaniu).
      });
    return () => {
      cancelled = true;
    };
  }, [service, version]);

  return service && state && state.service === service ? state.items : undefined;
}
