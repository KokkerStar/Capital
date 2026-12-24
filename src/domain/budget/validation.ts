import type { ValidationCode } from '../capital/validation';
import { isIsoDate } from '../shared/dates';
import { BASE_CURRENCY, isAmountMinor } from '../shared/money';
import { isIsoMonth } from '../shared/months';
import { err, ok, type Result } from '../shared/result';
import type {
  BudgetCategory,
  BudgetKind,
  BudgetPlanEntry,
  BudgetSettings,
  SavingsRateMode,
  Transaction,
} from './types';

export type BudgetValidationCode =
  ValidationCode | 'kindMismatch' | 'mustBePositive' | 'outOfRange' | 'duplicateName';

export interface BudgetValidationIssue {
  field: string;
  code: BudgetValidationCode;
}

export type BudgetCategoryInput = Pick<BudgetCategory, 'kind' | 'name'>;
export type TransactionInput = Pick<
  Transaction,
  'date' | 'kind' | 'categoryId' | 'amountMinor' | 'currency' | 'details'
>;
export type PlanEntryInput = Pick<
  BudgetPlanEntry,
  'categoryId' | 'month' | 'amountMinor' | 'currency'
>;

const MAX_NAME_LENGTH = 60;
const MAX_DETAILS_LENGTH = 500;
const MIN_BUDGET_YEAR = 2000;
const MAX_BUDGET_YEAR = 2100;
const MIN_SHIFT_DAY = 1;
const MAX_SHIFT_DAY = 31;

function isBudgetKind(value: string): value is BudgetKind {
  return value === 'income' || value === 'expense' || value === 'savings';
}

function isSavingsRateMode(value: string): value is SavingsRateMode {
  return value === 'allocated' || value === 'notSpent';
}

export function validateBudgetCategory(
  input: BudgetCategoryInput,
): Result<BudgetCategoryInput, BudgetValidationIssue[]> {
  const issues: BudgetValidationIssue[] = [];

  if (!isBudgetKind(input.kind)) {
    issues.push({ field: 'kind', code: 'required' });
  }

  const name = input.name.trim();
  if (name.length === 0) {
    issues.push({ field: 'name', code: 'required' });
  } else if (name.length > MAX_NAME_LENGTH) {
    issues.push({ field: 'name', code: 'tooLong' });
  }

  if (issues.length > 0) {
    return err(issues);
  }

  return ok({ kind: input.kind, name });
}

export function validateTransaction(
  input: TransactionInput,
  category: Pick<BudgetCategory, 'kind'> | undefined,
): Result<TransactionInput, BudgetValidationIssue[]> {
  const issues: BudgetValidationIssue[] = [];

  if (!isIsoDate(input.date)) {
    issues.push({ field: 'date', code: 'invalidDate' });
  }

  const validKind = isBudgetKind(input.kind);
  if (!validKind) {
    issues.push({ field: 'kind', code: 'required' });
  }

  if (input.categoryId.trim().length === 0 || category === undefined) {
    issues.push({ field: 'categoryId', code: 'required' });
  } else if (validKind && category.kind !== input.kind) {
    issues.push({ field: 'kind', code: 'kindMismatch' });
  }

  if (!isAmountMinor(input.amountMinor)) {
    issues.push({ field: 'amountMinor', code: 'invalidAmount' });
  } else if (input.amountMinor <= 0) {
    issues.push({ field: 'amountMinor', code: 'mustBePositive' });
  }

  if (input.currency !== BASE_CURRENCY) {
    issues.push({ field: 'currency', code: 'invalidCurrency' });
  }

  let normalizedDetails: string | undefined;
  if (input.details !== undefined) {
    const trimmedDetails = input.details.trim();
    if (trimmedDetails.length > MAX_DETAILS_LENGTH) {
      issues.push({ field: 'details', code: 'tooLong' });
    } else if (trimmedDetails.length > 0) {
      normalizedDetails = trimmedDetails;
    }
  }

  if (issues.length > 0) {
    return err(issues);
  }

  const value: TransactionInput = {
    date: input.date,
    kind: input.kind,
    categoryId: input.categoryId,
    amountMinor: input.amountMinor,
    currency: input.currency,
  };
  if (normalizedDetails !== undefined) {
    value.details = normalizedDetails;
  }

  return ok(value);
}

export function validatePlanEntry(
  input: PlanEntryInput,
): Result<PlanEntryInput, BudgetValidationIssue[]> {
  const issues: BudgetValidationIssue[] = [];

  if (input.categoryId.trim().length === 0) {
    issues.push({ field: 'categoryId', code: 'required' });
  }

  if (!isIsoMonth(input.month)) {
    issues.push({ field: 'month', code: 'invalidDate' });
  }

  if (!isAmountMinor(input.amountMinor) || input.amountMinor < 0) {
    issues.push({ field: 'amountMinor', code: 'invalidAmount' });
  }

  if (input.currency !== BASE_CURRENCY) {
    issues.push({ field: 'currency', code: 'invalidCurrency' });
  }

  if (issues.length > 0) {
    return err(issues);
  }

  return ok({
    categoryId: input.categoryId,
    month: input.month,
    amountMinor: input.amountMinor,
    currency: input.currency,
  });
}

export function validateBudgetSettings(
  input: BudgetSettings,
): Result<BudgetSettings, BudgetValidationIssue[]> {
  const issues: BudgetValidationIssue[] = [];

  if (
    !Number.isSafeInteger(input.budgetStartYear) ||
    input.budgetStartYear < MIN_BUDGET_YEAR ||
    input.budgetStartYear > MAX_BUDGET_YEAR
  ) {
    issues.push({ field: 'budgetStartYear', code: 'outOfRange' });
  }

  if (
    !Number.isSafeInteger(input.lateIncomeShift.fromDay) ||
    input.lateIncomeShift.fromDay < MIN_SHIFT_DAY ||
    input.lateIncomeShift.fromDay > MAX_SHIFT_DAY
  ) {
    issues.push({ field: 'fromDay', code: 'outOfRange' });
  }

  if (!isSavingsRateMode(input.savingsRateMode)) {
    issues.push({ field: 'savingsRateMode', code: 'required' });
  }

  if (issues.length > 0) {
    return err(issues);
  }

  return ok({
    budgetStartYear: input.budgetStartYear,
    lateIncomeShift: {
      enabled: input.lateIncomeShift.enabled,
      fromDay: input.lateIncomeShift.fromDay,
    },
    savingsRateMode: input.savingsRateMode,
  });
}

function normalizeCategoryName(name: string): string {
  return name.trim().toLocaleLowerCase('pl-PL');
}

/**
 * true, gdy wśród `existing` (ten sam rodzaj, niearchiwalne, inne id niż `excludeId`) jest nazwa
 * równa `name` po trim, bez rozróżniania wielkości liter (D17).
 */
export function isDuplicateCategoryName(
  name: string,
  kind: BudgetKind,
  existing: readonly Pick<BudgetCategory, 'id' | 'kind' | 'name' | 'archived'>[],
  excludeId?: string,
): boolean {
  const target = normalizeCategoryName(name);
  return existing.some(
    (category) =>
      category.kind === kind &&
      !category.archived &&
      category.id !== excludeId &&
      normalizeCategoryName(category.name) === target,
  );
}
