// Przypadki użycia (use-cases) i hooki łączące domain/ ze storage/. Jedyne miejsce importujące storage/.
export {
  CapitalProvider,
  useAppStatus,
  useAssetClasses,
  useCapitalService,
  useHoldings,
  type AppStatus,
} from './CapitalProvider';
export {
  NotFoundError,
  type AppDeps,
  type CapitalService,
  type CommandResult,
} from './capitalService';
