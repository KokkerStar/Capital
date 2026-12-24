import type { BudgetKind } from '../budget/types';
import { isIsoDate, type IsoDate } from '../shared/dates';
import { isAmountMinor, parseAmountInput } from '../shared/money';
import { err, ok, type Result } from '../shared/result';
import type { RawCell } from './types';

const MAX_EXCEL_SERIAL = 2_958_465; // 9999-12-31
const DAY_MS = 86_400_000;
const EXCEL_EPOCH_MS = Date.UTC(1899, 11, 30);
const DMY_RE = /^(\d{1,2})([./-])(\d{1,2})\2(\d{4})$/;

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** Data z komórki: ISO, `D.M.YYYY` (separator `.`, `-`, `/`) albo numer seryjny Excela. */
export function parseImportDate(cell: RawCell): IsoDate | null {
  if (typeof cell === 'number') {
    if (!Number.isInteger(cell) || cell < 1 || cell > MAX_EXCEL_SERIAL) {
      return null;
    }
    // Excel traktuje 1900 jako rok przestępny: serial 60 to nieistniejący 29.02.1900,
    // a serie 1–59 są przesunięte o jeden dzień względem epoki 30.12.1899.
    if (cell === 60) {
      return null;
    }
    const days = cell < 60 ? cell + 1 : cell;
    const d = new Date(EXCEL_EPOCH_MS + days * DAY_MS);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  }
  if (typeof cell !== 'string') {
    return null;
  }
  const text = cell.trim();
  if (isIsoDate(text)) {
    return text;
  }
  const match = DMY_RE.exec(text);
  if (!match) {
    return null;
  }
  const iso = `${match[4]}-${pad(Number(match[3]))}-${pad(Number(match[1]))}`;
  return isIsoDate(iso) ? iso : null;
}

export type ImportAmountError = 'invalidAmount' | 'mustBePositive';

/** Kwota w groszach; musi być dodatnia (D22). `absolute`: kwota ujemna bez znaku (D24). */
export function parseImportAmount(
  cell: RawCell,
  opts?: { absolute?: boolean },
): Result<number, ImportAmountError> {
  let minor: number;
  if (typeof cell === 'number') {
    const scaled = cell * 100;
    const rounded = Math.round(scaled);
    if (!Number.isFinite(scaled) || Math.abs(scaled - rounded) > 1e-6 || !isAmountMinor(rounded)) {
      return err('invalidAmount');
    }
    minor = rounded === 0 ? 0 : rounded;
  } else if (typeof cell === 'string') {
    const text = cell.replace(/zł|pln/gi, '').replace(/[\s\u00a0\u202f]/g, '');
    const parsed = parseAmountInput(text);
    if (!parsed.ok) {
      return err('invalidAmount');
    }
    minor = parsed.value;
  } else {
    return err('invalidAmount');
  }
  if (opts?.absolute && minor < 0) {
    minor = -minor;
  }
  return minor > 0 ? ok(minor) : err('mustBePositive');
}

const KIND_ALIASES: Record<string, BudgetKind> = {
  income: 'income',
  wpływ: 'income',
  wpływy: 'income',
  przychód: 'income',
  przychody: 'income',
  expense: 'expense',
  expenses: 'expense',
  wydatek: 'expense',
  wydatki: 'expense',
  savings: 'savings',
  saving: 'savings',
  oszczędność: 'savings',
  oszczędności: 'savings',
};

export function parseImportKind(cell: RawCell): BudgetKind | null {
  if (typeof cell !== 'string') {
    return null;
  }
  return KIND_ALIASES[cell.trim().toLocaleLowerCase('pl')] ?? null;
}
