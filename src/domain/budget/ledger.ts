import { compareIsoDate, isIsoDate, type IsoDate } from '../shared/dates';
import { sumMinor } from '../shared/money';
import { addMonths, firstDayOf, monthOf } from '../shared/months';
import type { BudgetSettings, Transaction } from './types';

export interface LedgerRow {
  transaction: Transaction;
  effectiveDate: IsoDate;
  signedMinor: number;
  balanceMinor: number;
}

function compareStrings(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

function signedAmount(tx: Pick<Transaction, 'kind' | 'amountMinor'>): number {
  if (tx.kind === 'income') {
    return tx.amountMinor;
  }
  return tx.amountMinor === 0 ? 0 : -tx.amountMinor;
}

function assertSingleCurrency(transactions: readonly Transaction[]): void {
  const first = transactions[0];
  if (first === undefined) {
    return;
  }
  for (const tx of transactions) {
    if (tx.currency !== first.currency) {
      throw new RangeError(
        `Transaction currency ${tx.currency} does not match expected currency ${first.currency}`,
      );
    }
  }
}

export function effectiveDate(
  tx: Pick<Transaction, 'date' | 'kind'>,
  shift: BudgetSettings['lateIncomeShift'],
): IsoDate {
  if (!isIsoDate(tx.date)) {
    throw new RangeError(`Invalid ISO date: ${tx.date}`);
  }

  if (tx.kind !== 'income' || !shift.enabled) {
    return tx.date;
  }

  const day = Number(tx.date.slice(8, 10));
  if (day >= shift.fromDay) {
    return firstDayOf(addMonths(monthOf(tx.date), 1));
  }

  return tx.date;
}

export function buildLedger(
  transactions: readonly Transaction[],
  shift: BudgetSettings['lateIncomeShift'],
): LedgerRow[] {
  if (transactions.length === 0) {
    return [];
  }

  assertSingleCurrency(transactions);

  const sorted = [...transactions].sort((a, b) => {
    const dateCmp = compareIsoDate(a.date, b.date);
    if (dateCmp !== 0) {
      return dateCmp;
    }
    const createdCmp = compareStrings(a.createdAt, b.createdAt);
    if (createdCmp !== 0) {
      return createdCmp;
    }
    return compareStrings(a.id, b.id);
  });

  const rows: LedgerRow[] = [];
  let runningBalance = 0;

  for (const tx of sorted) {
    const signedMinor = signedAmount(tx);
    runningBalance = sumMinor([runningBalance, signedMinor]);
    rows.push({
      transaction: tx,
      effectiveDate: effectiveDate(tx, shift),
      signedMinor,
      balanceMinor: runningBalance,
    });
  }

  return rows;
}

export function balanceAt(transactions: readonly Transaction[], date: IsoDate): number {
  if (!isIsoDate(date)) {
    throw new RangeError(`Invalid ISO date: ${date}`);
  }

  if (transactions.length === 0) {
    return 0;
  }

  assertSingleCurrency(transactions);

  const signedAmounts: number[] = [];
  for (const tx of transactions) {
    if (compareIsoDate(tx.date, date) <= 0) {
      signedAmounts.push(signedAmount(tx));
    }
  }

  return sumMinor(signedAmounts);
}
