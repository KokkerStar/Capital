import {
  BASE_CURRENCY,
  buildPlanProposal,
  err,
  isRateBp,
  ok,
  parseAmountInput,
  sumMinor,
  type BudgetCategory,
  type BudgetKind,
  type BudgetPlanEntry,
  type PlanProposal,
  type PlanProposalAmount,
  type Result,
} from '../domain';
import { buildPlanGrid, type PlanGrid } from './budgetPlanData';

/** Teksty pól procentowych: grupy i korekty kategorii (id → tekst). */
export interface ProposalRateTexts {
  kinds: Readonly<Record<BudgetKind, string>>;
  categories: Readonly<Record<string, string>>;
}

export interface ProposalView {
  proposal: PlanProposal;
  /** Plan roku docelowego po zapisie, razem z kwotami, które zostają. */
  grid: PlanGrid;
  /** Indeksy miesięcy, w których „Do rozdysponowania” jest ujemne. */
  deficitMonths: number[];
}

/** Procent z pola w punktach bazowych; puste pole = `null`. */
export function parseRate(text: string): Result<number | null, 'invalidRate'> {
  const normalized = text.trim().replace(/\s*%$/, '').replace(/^[−–]/, '-').replace(/^\+/, '');
  if (normalized === '') {
    return ok(null);
  }
  const parsed = parseAmountInput(normalized);
  return parsed.ok && isRateBp(parsed.value) ? ok(parsed.value) : err('invalidRate');
}

/** Kwoty roczne kategorii (id → suma). */
export function categoryTotals(amounts: readonly PlanProposalAmount[]): Map<string, number> {
  const totals = new Map<string, number>();
  for (const { categoryId, amountMinor } of amounts) {
    totals.set(categoryId, sumMinor([totals.get(categoryId) ?? 0, amountMinor]));
  }
  return totals;
}

export function buildProposalView(input: {
  sourceYear: number;
  categories: readonly BudgetCategory[];
  sourceEntries: readonly PlanProposalAmount[];
  targetEntries: readonly BudgetPlanEntry[];
  texts: ProposalRateTexts;
  replaceExisting: boolean;
}): Result<ProposalView, 'invalidRate' | 'outOfRange'> {
  const { texts, targetEntries } = input;
  const kinds: Record<BudgetKind, number> = { income: 0, expense: 0, savings: 0 };
  for (const kind of ['income', 'expense', 'savings'] as const) {
    const rate = parseRate(texts.kinds[kind]);
    if (!rate.ok) {
      return rate;
    }
    kinds[kind] = rate.value ?? 0;
  }
  const categoryRates = new Map<string, number>();
  const sourceIds = new Set(input.sourceEntries.map((entry) => entry.categoryId));
  for (const [id, text] of Object.entries(texts.categories)) {
    // Po zmianie źródła pole kategorii bez kwot znika, więc nie może blokować zapisu.
    if (!sourceIds.has(id)) {
      continue;
    }
    const rate = parseRate(text);
    if (!rate.ok) {
      return rate;
    }
    if (rate.value !== null) {
      categoryRates.set(id, rate.value);
    }
  }

  const proposal = buildPlanProposal({
    ...input,
    rates: { kinds, categories: categoryRates },
  });
  if (!proposal.ok) {
    return proposal;
  }

  const key = (item: { categoryId: string; month: string }) => `${item.month}:${item.categoryId}`;
  const written = new Set(proposal.value.amounts.map(key));
  const merged: BudgetPlanEntry[] = [
    ...targetEntries.filter((entry) => !written.has(key(entry))),
    ...proposal.value.amounts.map((amount) => ({
      ...amount,
      id: key(amount),
      currency: BASE_CURRENCY,
      createdAt: '',
      updatedAt: '',
    })),
  ];
  try {
    const grid = buildPlanGrid(input.categories, merged, input.sourceYear + 1);
    return ok({
      proposal: proposal.value,
      grid,
      deficitMonths: grid.toBeAllocated.months.flatMap((value, index) =>
        value < 0 ? [index] : [],
      ),
    });
  } catch (error) {
    // Pojedyncze kwoty mieszczą się w zakresie, ale ich suma już nie.
    if (error instanceof RangeError) {
      return err('outOfRange');
    }
    throw error;
  }
}
