import { sumMinor } from '../shared/money';
import { effectiveDate } from './ledger';
import { isInPeriod, type BudgetPeriod } from './period';
import { planAmount } from './plan';
import type {
  BudgetCategory,
  BudgetKind,
  BudgetPlanEntry,
  BudgetSettings,
  SavingsRateMode,
  Transaction,
} from './types';

export interface CategoryPerformance {
  categoryId: string;
  kind: BudgetKind;
  order: number;
  trackedMinor: number;
  budgetMinor: number;
  complBp: number | null;
  remainingMinor: number;
  excessMinor: number;
}

export interface PeriodTotals {
  incomeMinor: number;
  expenseMinor: number;
  savingsMinor: number;
  balanceMinor: number;
}

const KIND_ORDER: Record<BudgetKind, number> = {
  income: 0,
  expense: 1,
  savings: 2,
};

const MAX_SAFE_BIGINT = BigInt(Number.MAX_SAFE_INTEGER);
const MIN_SAFE_BIGINT = BigInt(Number.MIN_SAFE_INTEGER);

function compareStrings(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

export function ratioBp(numerator: number, denominator: number): number | null {
  if (!Number.isSafeInteger(numerator)) {
    throw new RangeError(`Numerator is not a safe integer: ${numerator}`);
  }
  if (!Number.isSafeInteger(denominator)) {
    throw new RangeError(`Denominator is not a safe integer: ${denominator}`);
  }
  if (denominator === 0) {
    return null;
  }

  const negative = numerator < 0 !== denominator < 0;
  const numBig = BigInt(numerator);
  const denBig = BigInt(denominator);
  const absNum = numBig < 0n ? -numBig : numBig;
  const absDen = denBig < 0n ? -denBig : denBig;

  const scaled = absNum * 10000n;
  const quotient = scaled / absDen;
  const remainder = scaled % absDen;
  const rounded = remainder * 2n >= absDen ? quotient + 1n : quotient;
  const signed = negative && rounded !== 0n ? -rounded : rounded;

  if (signed > MAX_SAFE_BIGINT || signed < MIN_SAFE_BIGINT) {
    throw new RangeError(`Ratio out of safe integer range: ${signed.toString()}`);
  }

  return Number(signed);
}

export function periodTotals(
  transactions: readonly Transaction[],
  period: BudgetPeriod,
  shift: BudgetSettings['lateIncomeShift'],
): PeriodTotals {
  const incomeAmounts: number[] = [];
  const expenseAmounts: number[] = [];
  const savingsAmounts: number[] = [];

  for (const tx of transactions) {
    const eff = effectiveDate(tx, shift);
    if (!isInPeriod(eff, period)) {
      continue;
    }
    if (tx.kind === 'income') {
      incomeAmounts.push(tx.amountMinor);
    } else if (tx.kind === 'expense') {
      expenseAmounts.push(tx.amountMinor);
    } else {
      savingsAmounts.push(tx.amountMinor);
    }
  }

  const incomeMinor = sumMinor(incomeAmounts);
  const expenseMinor = sumMinor(expenseAmounts);
  const savingsMinor = sumMinor(savingsAmounts);
  const balanceMinor = sumMinor([incomeMinor, -expenseMinor, -savingsMinor]);

  return {
    incomeMinor,
    expenseMinor,
    savingsMinor,
    balanceMinor,
  };
}

export function categoryPerformance(input: {
  categories: readonly BudgetCategory[];
  planEntries: readonly BudgetPlanEntry[];
  transactions: readonly Transaction[];
  period: BudgetPeriod;
  shift: BudgetSettings['lateIncomeShift'];
}): CategoryPerformance[] {
  const trackedByCategory = new Map<string, number[]>();

  for (const tx of input.transactions) {
    const eff = effectiveDate(tx, input.shift);
    if (!isInPeriod(eff, input.period)) {
      continue;
    }
    const list = trackedByCategory.get(tx.categoryId);
    if (list !== undefined) {
      list.push(tx.amountMinor);
    } else {
      trackedByCategory.set(tx.categoryId, [tx.amountMinor]);
    }
  }

  const sortedCategories = [...input.categories].sort((a, b) => {
    const kindDiff = KIND_ORDER[a.kind] - KIND_ORDER[b.kind];
    if (kindDiff !== 0) {
      return kindDiff;
    }
    if (a.order !== b.order) {
      return a.order - b.order;
    }
    return compareStrings(a.id, b.id);
  });

  const rows: CategoryPerformance[] = [];
  for (const category of sortedCategories) {
    const trackedMinor = sumMinor(trackedByCategory.get(category.id) ?? []);
    const budgetMinor = planAmount(input.planEntries, category.id, input.period);

    if (category.archived && trackedMinor === 0 && budgetMinor === 0) {
      continue;
    }

    const diff = sumMinor([budgetMinor, -trackedMinor]);
    const remainingMinor = diff > 0 ? diff : 0;
    const excessMinor = diff < 0 ? -diff : 0;

    rows.push({
      categoryId: category.id,
      kind: category.kind,
      order: category.order,
      trackedMinor,
      budgetMinor,
      complBp: ratioBp(trackedMinor, budgetMinor),
      remainingMinor,
      excessMinor,
    });
  }

  return rows;
}

export function savingsRateBp(totals: PeriodTotals, mode: SavingsRateMode): number | null {
  if (mode === 'allocated') {
    return ratioBp(totals.savingsMinor, totals.incomeMinor);
  }
  return ratioBp(sumMinor([totals.incomeMinor, -totals.expenseMinor]), totals.incomeMinor);
}
