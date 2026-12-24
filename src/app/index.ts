// Przypadki użycia (use-cases) i hooki łączące domain/ ze storage/. Jedyne miejsce importujące storage/.
export {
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
  type AppStatus,
  type SnapshotState,
} from './CapitalProvider';
export {
  NotFoundError,
  type AppDeps,
  type AssetClassUsage,
  type BudgetCommandResult,
  type CapitalService,
  type CategoryUsage,
  type CommandResult,
  type DeletionResult,
  type HoldingUsage,
  type ImportPreview,
  type PlanImportCommit,
  type PlanImportError,
  type PlanImportSummary,
  type TransactionImportCommit,
  type TransactionImportError,
  type TransactionDraft,
  type ValuationDraft,
} from './capitalService';
export { getPersistenceState, requestPersistence, type PersistenceState } from './persistence';
export { parseImportFile } from './import/parseImportFile';
export {
  THEME_COLORS,
  THEME_STORAGE_KEY,
  applyTheme,
  readStoredTheme,
  resolveInitialTheme,
  storeTheme,
  useTheme,
  type Theme,
} from './theme';
