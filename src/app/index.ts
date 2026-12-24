// Przypadki użycia (use-cases) i hooki łączące domain/ ze storage/. Jedyne miejsce importujące storage/.
export {
  CapitalProvider,
  useAppStatus,
  useAssetClasses,
  useBudgetCategories,
  useBudgetSettings,
  useCapitalService,
  useHoldings,
  usePlanEntries,
  usePortfolioSnapshot,
  useToday,
  useValuations,
  type AppStatus,
  type SnapshotState,
} from './CapitalProvider';
export {
  NotFoundError,
  type AppDeps,
  type BudgetCommandResult,
  type CapitalService,
  type CommandResult,
  type ImportPreview,
  type ValuationDraft,
} from './capitalService';
export { getPersistenceState, requestPersistence, type PersistenceState } from './persistence';
