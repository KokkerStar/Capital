// Przypadki użycia (use-cases) i hooki łączące domain/ ze storage/. Jedyne miejsce importujące storage/.
export {
  CapitalProvider,
  useAppStatus,
  useAssetClasses,
  useCapitalService,
  useHoldings,
  usePortfolioSnapshot,
  useToday,
  useValuations,
  type AppStatus,
} from './CapitalProvider';
export {
  NotFoundError,
  type AppDeps,
  type CapitalService,
  type CommandResult,
  type ImportPreview,
  type ValuationDraft,
} from './capitalService';
