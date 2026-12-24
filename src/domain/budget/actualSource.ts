import { sumMinor } from '../shared/money';
import { monthOf, type IsoMonth } from '../shared/months';
import { effectiveDate } from './ledger';
import { periodMonths } from './period';
import type { PlanProposalAmount } from './proposal';
import type { BudgetPlanEntry, BudgetSettings, Transaction } from './types';

export interface ActualPlanSource {
  /** Kwoty roku źródłowego: z transakcji albo, w brakujących miesiącach, z planu. */
  amounts: PlanProposalAmount[];
  /** Zakończone miesiące z transakcjami. */
  actualMonths: IsoMonth[];
  /** Pozostałe miesiące, w których jest plan. */
  planMonths: IsoMonth[];
  /** Miesiące bez wykonania i bez planu. */
  emptyMonths: IsoMonth[];
}

/**
 * Podstawa propozycji planu z wykonania (T38, D40). Miesiąc jest liczony w całości z transakcji
 * albo w całości z planu, więc kategoria bez transakcji w miesiącu z wykonaniem nie dostaje kwoty.
 */
export function buildActualPlanSource(input: {
  year: number;
  /** Bieżący miesiąc; on i późniejsze nie są jeszcze zakończone. */
  currentMonth: IsoMonth;
  planEntries: readonly BudgetPlanEntry[];
  transactions: readonly Transaction[];
  shift: BudgetSettings['lateIncomeShift'];
}): ActualPlanSource {
  const tracked = new Map<IsoMonth, Map<string, number>>();
  const active = new Set<IsoMonth>();
  for (const tx of input.transactions) {
    const month = monthOf(effectiveDate(tx, input.shift));
    // Sam przesunięty wpływ nie świadczy o tym, że miesiąc był prowadzony.
    if (month === monthOf(tx.date)) {
      active.add(month);
    }
    const byCategory = tracked.get(month) ?? new Map<string, number>();
    byCategory.set(tx.categoryId, sumMinor([byCategory.get(tx.categoryId) ?? 0, tx.amountMinor]));
    tracked.set(month, byCategory);
  }

  const source: ActualPlanSource = {
    amounts: [],
    actualMonths: [],
    planMonths: [],
    emptyMonths: [],
  };
  for (const month of periodMonths({ kind: 'year', year: input.year })) {
    if (month < input.currentMonth && active.has(month)) {
      source.actualMonths.push(month);
      for (const [categoryId, amountMinor] of tracked.get(month) ?? []) {
        source.amounts.push({ categoryId, month, amountMinor });
      }
      continue;
    }
    const planned = input.planEntries.filter((entry) => entry.month === month);
    (planned.length > 0 ? source.planMonths : source.emptyMonths).push(month);
    for (const { categoryId, amountMinor } of planned) {
      source.amounts.push({ categoryId, month, amountMinor });
    }
  }
  return source;
}
