import { err, ok, type Result } from './result';

export type CurrencyCode = string;

export const BASE_CURRENCY: CurrencyCode = 'PLN';

const CURRENCY_CODE_RE = /^[A-Z]{3}$/;
const PLAIN_INT_RE = /^\d+$/;
const GROUPED_INT_RE = /^\d{1,3}(?:[ \u00A0\u202F]\d{3})+$/;
const DIGITS_RE = /^\d+$/;
const THOUSANDS_SEP_RE = /[ \u00A0\u202F]/g;

const MAX_SAFE_BIGINT = BigInt(Number.MAX_SAFE_INTEGER);
const MIN_SAFE_BIGINT = BigInt(Number.MIN_SAFE_INTEGER);

export function isCurrencyCode(value: string): boolean {
  return CURRENCY_CODE_RE.test(value);
}

export function isAmountMinor(value: number): boolean {
  return Number.isSafeInteger(value);
}

export function sumMinor(values: readonly number[]): number {
  let total = 0n;
  for (const value of values) {
    if (!Number.isSafeInteger(value)) {
      throw new RangeError(`Value is not a safe integer: ${value}`);
    }
    total += BigInt(value);
  }
  if (total > MAX_SAFE_BIGINT || total < MIN_SAFE_BIGINT) {
    throw new RangeError(`Sum out of safe integer range: ${total.toString()}`);
  }
  return Number(total);
}

export type AmountParseError = 'empty' | 'invalidFormat' | 'tooManyDecimals' | 'outOfRange';

export function parseAmountInput(input: string): Result<number, AmountParseError> {
  const trimmed = input.trim();
  if (trimmed === '') {
    return err('empty');
  }

  let negative = false;
  let body = trimmed;
  if (body.startsWith('-')) {
    negative = true;
    body = body.slice(1);
  }

  if (body === '') {
    return err('invalidFormat');
  }

  const parts = body.split(/[.,]/);
  if (parts.length > 2) {
    return err('invalidFormat');
  }

  const intPart = parts[0] ?? '';
  const fracPart = parts[1];

  if (!PLAIN_INT_RE.test(intPart) && !GROUPED_INT_RE.test(intPart)) {
    return err('invalidFormat');
  }

  if (fracPart !== undefined) {
    if (!DIGITS_RE.test(fracPart)) {
      return err('invalidFormat');
    }
    if (fracPart.length > 2) {
      return err('tooManyDecimals');
    }
  }

  const intDigits = intPart.replace(THOUSANDS_SEP_RE, '');
  const fracDigits = (fracPart ?? '').padEnd(2, '0');
  const unsignedMinor = BigInt(intDigits + fracDigits);
  const signedMinor = negative ? -unsignedMinor : unsignedMinor;

  if (signedMinor > MAX_SAFE_BIGINT || signedMinor < MIN_SAFE_BIGINT) {
    return err('outOfRange');
  }

  const result = Number(signedMinor);
  return ok(result === 0 ? 0 : result);
}

export function formatAmountInput(amountMinor: number): string {
  if (!Number.isSafeInteger(amountMinor)) {
    throw new RangeError(`Value is not a safe integer: ${amountMinor}`);
  }
  const negative = amountMinor < 0;
  const abs = Math.abs(amountMinor);
  const intPart = Math.trunc(abs / 100);
  const fracPart = abs % 100;
  return `${negative ? '-' : ''}${intPart},${String(fracPart).padStart(2, '0')}`;
}

export function formatMoney(amountMinor: number, currency: CurrencyCode, locale = 'pl-PL'): string {
  const normalizedMinor = amountMinor === 0 ? 0 : amountMinor;
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
  }).format(normalizedMinor / 100);
}
