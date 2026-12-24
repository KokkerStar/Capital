// Publiczne API warstwy domain/ — czysty TypeScript bez Reacta, IndexedDB ani zegara systemowego.
export { err, ok, type Result } from './shared/result';
export {
  BASE_CURRENCY,
  formatAmountInput,
  formatMoney,
  isAmountMinor,
  isCurrencyCode,
  parseAmountInput,
  sumMinor,
  type AmountParseError,
  type CurrencyCode,
} from './shared/money';
export { compareIsoDate, formatIsoDate, isIsoDate, isLeapYear, type IsoDate } from './shared/dates';
export {
  addMonths,
  daysInMonth,
  firstDayOf,
  isIsoMonth,
  monthOf,
  type IsoMonth,
} from './shared/months';
export type { RecordMeta } from './shared/record';
export { apportion } from './shared/apportion';
export { formatShareBp } from './shared/percent';
export { pluralPl, type PluralForms } from './shared/plural';
export { DEFAULT_LOCALE, type AppSettings } from './shared/settings';

export type { AssetClass, Holding, Valuation } from './capital/types';
export { DEFAULT_ASSET_CLASSES } from './capital/defaults';
export {
  validateAssetClass,
  validateHolding,
  validateValuation,
  type AssetClassInput,
  type HoldingInput,
  type ValidationCode,
  type ValidationIssue,
  type ValuationInput,
} from './capital/validation';
export {
  buildPortfolioSnapshot,
  latestValuation,
  type ClassSlice,
  type HoldingSlice,
  type PortfolioSnapshot,
  type UnvaluedHolding,
} from './capital/portfolio';
export { buildCapitalHistory, type CapitalHistoryPoint } from './capital/history';
export {
  BACKUP_FORMAT,
  BACKUP_SCHEMA_VERSION,
  backupFileName,
  countBackup,
  parseBackup,
  serializeBackup,
  type BackupCounts,
  type BackupData,
  type BackupFile,
  type BackupIssue,
  type BackupIssueCode,
} from './backup/backup';

export type {
  BudgetCategory,
  BudgetKind,
  BudgetPlanEntry,
  BudgetSettings,
  SavingsRateMode,
  Transaction,
} from './budget/types';
export { defaultBudgetSettings } from './budget/defaults';
export {
  isDuplicateCategoryName,
  validateBudgetCategory,
  validateBudgetSettings,
  validatePlanEntry,
  validateTransaction,
  type BudgetCategoryInput,
  type BudgetValidationCode,
  type BudgetValidationIssue,
  type PlanEntryInput,
  type TransactionInput,
} from './budget/validation';
export { balanceAt, buildLedger, effectiveDate, type LedgerRow } from './budget/ledger';
export {
  isInPeriod,
  periodDays,
  periodMonths,
  periodRange,
  type BudgetPeriod,
} from './budget/period';
export { clampToStartYear, firstBudgetMonth } from './budget/startYear';
export {
  planAmount,
  planRowTotals,
  planSectionTotals,
  toBeAllocated,
  type MonthArray,
  type PlanTotals,
} from './budget/plan';
export { buildActualPlanSource, type ActualPlanSource } from './budget/actualSource';
export {
  applyRateBp,
  buildPlanProposal,
  isRateBp,
  type PlanProposal,
  type PlanProposalAmount,
  type PlanProposalRates,
} from './budget/proposal';
export {
  categoryPerformance,
  periodTotals,
  ratioBp,
  savingsRateBp,
  type CategoryPerformance,
  type PeriodTotals,
} from './budget/performance';
export {
  monthlyPerformance,
  sortByPerformance,
  topCategories,
  type ChartSlice,
  type MonthlyAmounts,
} from './budget/charts';
export {
  capitalContributions,
  categoryLink,
  type CapitalContributions,
  type CapitalLink,
} from './budget/contributions';
export {
  MAX_IMPORT_BYTES,
  MAX_IMPORT_ROWS,
  type CategoryResolution,
  type ColumnMapping,
  type ImportCategoryKey,
  type ImportField,
  type ImportIssueCode,
  type ImportParseError,
  type ImportRowIssue,
  type ImportBatch,
  type ImportTransactionDraft,
  type RawCell,
  type RawSheet,
  type RawWorkbook,
  type TransactionImportReport,
} from './import/types';
export { importSourceOf, trimRows } from './import/rows';
export { parseCsv } from './import/csv';
export {
  parseImportAmount,
  parseImportDate,
  parseImportKind,
  type ImportAmountError,
} from './import/cells';
export { guessColumnMapping, isMappingComplete, REQUIRED_IMPORT_FIELDS } from './import/mapping';
export {
  categoryKeyId,
  normalizeCategoryName,
  suggestCategoryResolutions,
} from './import/categories';
export { buildTransactionImport, type TransactionImportInput } from './import/transactions';
export {
  parsePlanSheet,
  type PlanImportCategory,
  type PlanImportIssue,
  type PlanImportIssueCode,
  type PlanSheet,
} from './import/plan';
export { parsePastedPlan, type PastedPlan, type PastedPlanOptions } from './import/pastedPlan';
