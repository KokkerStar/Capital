import {
  balanceAt,
  buildLedger,
  monthOf,
  periodRange,
  periodTotals,
  type BudgetCategory,
  type BudgetKind,
  type BudgetSettings,
  type IsoDate,
  type IsoMonth,
  type PeriodTotals,
  type Transaction,
} from '../domain';

export interface TransactionRow {
  transaction: Transaction;
  category: BudgetCategory | undefined;
  effectiveDate: IsoDate;
  /** `effectiveDate !== transaction.date` (przesunięcie późnego wpływu, D15). */
  shifted: boolean;
  /** + wpływ, − wydatek i oszczędność. */
  signedMinor: number;
  /** Saldo narastające (D14) po tej transakcji, liczone ze wszystkich transakcji. */
  balanceMinor: number;
}

export interface MonthView {
  month: IsoMonth;
  /** Transakcje z datą w `month`, po filtrach, kolejność D14. */
  rows: TransactionRow[];
  /** Podsumowanie miesiąca po dacie efektywnej, bez filtrów. */
  totals: PeriodTotals;
  /** Saldo wszystkich transakcji na ostatni dzień miesiąca. */
  closingBalanceMinor: number;
}

export function buildMonthView(input: {
  transactions: readonly Transaction[];
  categories: readonly BudgetCategory[];
  month: IsoMonth;
  shift: BudgetSettings['lateIncomeShift'];
  filter?: { kind?: BudgetKind; categoryId?: string };
}): MonthView {
  const { transactions, categories, month, shift, filter } = input;
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const period = { kind: 'month', month } as const;

  const rows: TransactionRow[] = [];
  for (const row of buildLedger(transactions, shift)) {
    const tx = row.transaction;
    if (monthOf(tx.date) !== month) {
      continue;
    }
    if (filter?.kind !== undefined && tx.kind !== filter.kind) {
      continue;
    }
    if (filter?.categoryId !== undefined && tx.categoryId !== filter.categoryId) {
      continue;
    }
    rows.push({
      transaction: tx,
      category: categoryById.get(tx.categoryId),
      effectiveDate: row.effectiveDate,
      shifted: row.effectiveDate !== tx.date,
      signedMinor: row.signedMinor,
      balanceMinor: row.balanceMinor,
    });
  }

  return {
    month,
    rows,
    totals: periodTotals(transactions, period, shift),
    closingBalanceMinor: balanceAt(transactions, periodRange(period).end),
  };
}
