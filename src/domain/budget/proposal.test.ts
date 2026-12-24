import { describe, expect, it } from 'vitest';
import { applyRateBp, buildPlanProposal, type PlanProposalRates } from './proposal';
import { FIXTURE_CATEGORIES } from './test-fixtures';
import type { BudgetPlanEntry } from './types';

const META = { createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' };

function entry(categoryId: string, month: string, amountMinor: number): BudgetPlanEntry {
  return { id: `${categoryId}-${month}`, categoryId, month, amountMinor, currency: 'PLN', ...META };
}

function rates(
  kinds: Partial<PlanProposalRates['kinds']> = {},
  categories: [string, number][] = [],
): PlanProposalRates {
  return {
    kinds: { income: 0, expense: 0, savings: 0, ...kinds },
    categories: new Map(categories),
  };
}

function build(options: {
  source: BudgetPlanEntry[];
  target?: BudgetPlanEntry[];
  rates?: PlanProposalRates;
  replaceExisting?: boolean;
}) {
  return buildPlanProposal({
    sourceYear: 2026,
    categories: FIXTURE_CATEGORIES,
    sourceEntries: options.source,
    targetEntries: options.target ?? [],
    rates: options.rates ?? rates(),
    replaceExisting: options.replaceExisting ?? false,
  });
}

describe('applyRateBp', () => {
  it.each([
    [100_000, 350, 103_500],
    [10, 500, 11], // 10,5 gr: połówka w górę
    [10, 400, 10], // 10,4 gr
    [12_345, 0, 12_345],
    [100_000, -1_000, 90_000],
    [100_000, -10_000, 0],
  ])('%i at %i bp is %i', (amount, rate, expected) => {
    expect(applyRateBp(amount, rate)).toEqual({ ok: true, value: expected });
  });

  it('stays exact for large amounts and reports overflow', () => {
    expect(applyRateBp(Number.MAX_SAFE_INTEGER, 0)).toEqual({
      ok: true,
      value: Number.MAX_SAFE_INTEGER,
    });
    expect(applyRateBp(Number.MAX_SAFE_INTEGER, 1)).toEqual({ ok: false, error: 'outOfRange' });
  });
});

describe('buildPlanProposal', () => {
  it('moves each month to the next year and prefers the category rate', () => {
    const result = build({
      source: [
        entry('I1', '2026-12', 100_000),
        entry('E1', '2026-03', 20_000),
        entry('E2', '2026-03', 20_000),
        entry('E1', '2025-03', 99),
      ],
      rates: rates({ income: 350, expense: 1_000 }, [['E2', 0]]),
    });

    expect(result).toEqual({
      ok: true,
      value: {
        amounts: [
          { categoryId: 'I1', month: '2027-12', amountMinor: 103_500 },
          { categoryId: 'E1', month: '2027-03', amountMinor: 22_000 },
          { categoryId: 'E2', month: '2027-03', amountMinor: 20_000 },
        ],
        conflicts: 0,
        skippedArchived: 0,
      },
    });
  });

  it('keeps amounts of the target year unless replacing is chosen', () => {
    const input = {
      source: [entry('E1', '2026-01', 100), entry('E1', '2026-02', 200)],
      target: [entry('E1', '2027-01', 777)],
    };

    expect(build(input)).toMatchObject({
      value: { amounts: [{ month: '2027-02', amountMinor: 200 }], conflicts: 1 },
    });
    expect(build({ ...input, replaceExisting: true })).toMatchObject({
      value: {
        amounts: [
          { month: '2027-01', amountMinor: 100 },
          { month: '2027-02', amountMinor: 200 },
        ],
        conflicts: 1,
      },
    });
  });

  it('does not write amounts that are already the same', () => {
    expect(
      build({
        source: [entry('E1', '2026-01', 100)],
        target: [entry('E1', '2027-01', 100)],
        replaceExisting: true,
      }),
    ).toMatchObject({ value: { amounts: [], conflicts: 0 } });
  });

  it('writes nothing for a zero result, also when replacing', () => {
    expect(
      build({
        source: [entry('E1', '2026-01', 100)],
        target: [entry('E1', '2027-01', 50)],
        rates: rates({ expense: -10_000 }),
        replaceExisting: true,
      }),
    ).toMatchObject({ value: { amounts: [], conflicts: 0 } });
  });

  it('skips archived categories and counts them once', () => {
    expect(
      build({ source: [entry('E3', '2026-01', 100), entry('E3', '2026-02', 100)] }),
    ).toMatchObject({ value: { amounts: [], skippedArchived: 1 } });
  });

  it('rejects rates outside −100%…1000% and too large results', () => {
    const source = [entry('E1', '2026-01', 100)];
    expect(build({ source, rates: rates({ expense: -10_001 }) })).toMatchObject({
      error: 'invalidRate',
    });
    expect(build({ source, rates: rates({}, [['E1', 100_001]]) })).toMatchObject({
      error: 'invalidRate',
    });
    expect(
      build({
        source: [entry('E1', '2026-01', Number.MAX_SAFE_INTEGER)],
        rates: rates({ expense: 100 }),
      }),
    ).toMatchObject({ error: 'outOfRange' });
  });
});
