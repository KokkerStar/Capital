import type { IsoDate } from '../shared/dates';
import type { CurrencyCode } from '../shared/money';
import type { IsoMonth } from '../shared/months';
import type { RecordMeta } from '../shared/record';

export type BudgetKind = 'income' | 'expense' | 'savings';
export type SavingsRateMode = 'allocated' | 'notSpent';

export interface BudgetSettings {
  budgetStartYear: number;
  lateIncomeShift: { enabled: boolean; fromDay: number };
  savingsRateMode: SavingsRateMode;
}

export interface BudgetCategory extends RecordMeta {
  kind: BudgetKind;
  name: string;
  order: number;
  archived: boolean;
  linkedAssetClassId?: string;
  linkedHoldingId?: string;
}

export interface BudgetPlanEntry extends RecordMeta {
  categoryId: string;
  month: IsoMonth;
  amountMinor: number;
  currency: CurrencyCode;
}

export interface Transaction extends RecordMeta {
  date: IsoDate;
  kind: BudgetKind;
  categoryId: string;
  amountMinor: number;
  currency: CurrencyCode;
  details?: string;
}
