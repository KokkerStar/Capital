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
export { compareIsoDate, formatIsoDate, isIsoDate, type IsoDate } from './shared/dates';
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
export {
  BACKUP_FORMAT,
  BACKUP_SCHEMA_VERSION,
  backupFileName,
  countBackup,
  parseBackup,
  serializeBackup,
  type BackupData,
  type BackupFile,
  type BackupIssue,
  type BackupIssueCode,
} from './backup/backup';
