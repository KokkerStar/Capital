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
  type BudgetCommandResult,
  type CapitalService,
  type CommandResult,
  type ImportPreview,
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
