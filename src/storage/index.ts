// Publiczne API warstwy storage/ — IndexedDB: schemat, migracje, repozytoria, seed.
export {
  DB_NAME,
  SCHEMA_VERSION,
  StorageUnavailableError,
  openCapitalDb,
  type CapitalDB,
  type CapitalDatabase,
} from './db';
export { MIGRATIONS, runMigrations, type Migration } from './migrations';
export {
  deletePlanEntry,
  deleteTransaction,
  deleteValuation,
  getBudgetCategory,
  getPlanEntry,
  getTransaction,
  listBudgetCategories,
  listPlanEntries,
  listTransactions,
  putBudgetCategories,
  putBudgetCategory,
  putPlanEntry,
  putTransaction,
  getAssetClass,
  getHolding,
  getSettings,
  listAssetClasses,
  listHoldings,
  listValuations,
  putAssetClass,
  putHolding,
  putHoldingWithValuation,
  putSettings,
  putValuation,
} from './repositories';
export { ensureSeeded, type SeedDeps } from './seed';
export { exportAll, replaceAll } from './backup';
export {
  commitImportBatch,
  deleteImportBatch,
  listImportBatches,
  type ImportBatchDeletion,
  type ImportBatchWrite,
} from './importBatches';
export { commitPlanEntries, type PlanImportWrite } from './planImport';
export {
  deleteAssetClass,
  deleteBudgetCategory,
  deleteHolding,
  getAssetClassUsage,
  getCategoryUsage,
  getHoldingUsage,
  type AssetClassUsage,
  type CategoryUsage,
  type DeletionResult,
  type HoldingUsage,
} from './deletions';
