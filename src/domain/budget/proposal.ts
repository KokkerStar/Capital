import { addMonths, type IsoMonth } from '../shared/months';
import { err, ok, type Result } from '../shared/result';
import { periodMonths } from './period';
import type { BudgetCategory, BudgetKind, BudgetPlanEntry } from './types';

/** Zakres zmiany w punktach bazowych: od −100% do +1000%. */
export const MIN_RATE_BP = -10_000;
export const MAX_RATE_BP = 100_000;

export interface PlanProposalRates {
  /** Punkty bazowe: 350 = +3,5%. */
  kinds: Readonly<Record<BudgetKind, number>>;
  /** Własny procent kategorii; brak = procent grupy. */
  categories: ReadonlyMap<string, number>;
}

export interface PlanProposalAmount {
  categoryId: string;
  month: IsoMonth;
  amountMinor: number;
}

export interface PlanProposal {
  /** Kwoty do zapisania w roku docelowym, zawsze > 0. */
  amounts: PlanProposalAmount[];
  /** Ile innych kwot jest już wpisanych tam, gdzie trafia propozycja. */
  conflicts: number;
  skippedArchived: number;
}

export function isRateBp(value: number): boolean {
  return Number.isSafeInteger(value) && value >= MIN_RATE_BP && value <= MAX_RATE_BP;
}

/** `kwota × (100% + zmiana)` do grosza, połówki w górę; kwota i wynik są nieujemne. */
export function applyRateBp(amountMinor: number, rateBp: number): Result<number, 'outOfRange'> {
  const scaled = (BigInt(amountMinor) * BigInt(10_000 + rateBp) + 5_000n) / 10_000n;
  return scaled > BigInt(Number.MAX_SAFE_INTEGER) ? err('outOfRange') : ok(Number(scaled));
}

/** Propozycja planu na rok po `sourceYear` (T33, D35). */
export function buildPlanProposal(input: {
  sourceYear: number;
  categories: readonly BudgetCategory[];
  /** Kwoty z planu (D35) albo z wykonania (D40). */
  sourceEntries: readonly PlanProposalAmount[];
  targetEntries: readonly BudgetPlanEntry[];
  rates: PlanProposalRates;
  replaceExisting: boolean;
}): Result<PlanProposal, 'invalidRate' | 'outOfRange'> {
  const { rates } = input;
  if (![...Object.values(rates.kinds), ...rates.categories.values()].every(isRateBp)) {
    return err('invalidRate');
  }

  const sourceMonths = new Set(periodMonths({ kind: 'year', year: input.sourceYear }));
  const categories = new Map(input.categories.map((category) => [category.id, category]));
  const key = (categoryId: string, month: IsoMonth) => `${month}:${categoryId}`;
  const existing = new Map(
    input.targetEntries.map((entry) => [key(entry.categoryId, entry.month), entry.amountMinor]),
  );

  const amounts: PlanProposalAmount[] = [];
  const archived = new Set<string>();
  let conflicts = 0;
  for (const { categoryId, month: sourceMonth, amountMinor: sourceAmount } of input.sourceEntries) {
    const category = categories.get(categoryId);
    if (!category || !sourceMonths.has(sourceMonth)) {
      continue;
    }
    if (category.archived) {
      archived.add(categoryId);
      continue;
    }
    const scaled = applyRateBp(
      sourceAmount,
      rates.categories.get(categoryId) ?? rates.kinds[category.kind],
    );
    if (!scaled.ok) {
      return scaled;
    }
    const month = addMonths(sourceMonth, 12);
    const current = existing.get(key(categoryId, month));
    if (scaled.value === 0 || scaled.value === current) {
      continue;
    }
    if (current !== undefined) {
      conflicts += 1;
      if (!input.replaceExisting) {
        continue;
      }
    }
    amounts.push({ categoryId, month, amountMinor: scaled.value });
  }

  return ok({ amounts, conflicts, skippedArchived: archived.size });
}
