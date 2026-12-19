import { isIsoDate } from '../shared/dates';
import { isAmountMinor, isCurrencyCode } from '../shared/money';
import { err, ok, type Result } from '../shared/result';
import type { AssetClass, Holding, Valuation } from './types';

export type ValidationCode =
  | 'required'
  | 'tooLong'
  | 'invalidColor'
  | 'invalidDate'
  | 'futureDate'
  | 'invalidAmount'
  | 'invalidCurrency'
  | 'currencyMismatch';

export interface ValidationIssue {
  field: string;
  code: ValidationCode;
}

export type AssetClassInput = Pick<AssetClass, 'name' | 'color'>;
export type HoldingInput = Pick<Holding, 'assetClassId' | 'name' | 'currency' | 'note'>;
export type ValuationInput = Pick<Valuation, 'date' | 'amountMinor' | 'currency'>;

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const MAX_NAME_LENGTH = 60;
const MAX_NOTE_LENGTH = 500;

function validateName(rawName: string, issues: ValidationIssue[]): string {
  const name = rawName.trim();
  if (name.length === 0) {
    issues.push({ field: 'name', code: 'required' });
  } else if (name.length > MAX_NAME_LENGTH) {
    issues.push({ field: 'name', code: 'tooLong' });
  }
  return name;
}

export function validateAssetClass(
  input: AssetClassInput,
): Result<AssetClassInput, ValidationIssue[]> {
  const issues: ValidationIssue[] = [];
  const name = validateName(input.name, issues);

  if (!HEX_COLOR_RE.test(input.color)) {
    issues.push({ field: 'color', code: 'invalidColor' });
  }

  if (issues.length > 0) {
    return err(issues);
  }

  return ok({ name, color: input.color });
}

export function validateHolding(input: HoldingInput): Result<HoldingInput, ValidationIssue[]> {
  const issues: ValidationIssue[] = [];

  if (input.assetClassId.trim().length === 0) {
    issues.push({ field: 'assetClassId', code: 'required' });
  }

  const name = validateName(input.name, issues);

  if (!isCurrencyCode(input.currency)) {
    issues.push({ field: 'currency', code: 'invalidCurrency' });
  }

  let normalizedNote: string | undefined;
  if (input.note !== undefined) {
    const trimmedNote = input.note.trim();
    if (trimmedNote.length > MAX_NOTE_LENGTH) {
      issues.push({ field: 'note', code: 'tooLong' });
    } else if (trimmedNote.length > 0) {
      normalizedNote = trimmedNote;
    }
  }

  if (issues.length > 0) {
    return err(issues);
  }

  return ok({
    assetClassId: input.assetClassId,
    name,
    currency: input.currency,
    note: normalizedNote,
  });
}

export function validateValuation(
  input: ValuationInput,
  holding: Pick<Holding, 'currency'>,
): Result<ValuationInput, ValidationIssue[]> {
  const issues: ValidationIssue[] = [];

  if (!isIsoDate(input.date)) {
    issues.push({ field: 'date', code: 'invalidDate' });
  }

  if (!isAmountMinor(input.amountMinor)) {
    issues.push({ field: 'amountMinor', code: 'invalidAmount' });
  }

  if (!isCurrencyCode(input.currency)) {
    issues.push({ field: 'currency', code: 'invalidCurrency' });
  } else if (input.currency !== holding.currency) {
    issues.push({ field: 'currency', code: 'currencyMismatch' });
  }

  if (issues.length > 0) {
    return err(issues);
  }

  return ok({
    date: input.date,
    amountMinor: input.amountMinor,
    currency: input.currency,
  });
}
