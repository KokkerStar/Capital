import { describe, expect, it } from 'vitest';
import type { BudgetCategory, BudgetPlanEntry } from '../domain';
import { buildProposalView, parseRate, type ProposalRateTexts } from './budgetPlanProposalData';
import { planProposalActualLines } from './texts';

const META = { createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' };
const CATEGORIES: BudgetCategory[] = [
  { id: 'I1', kind: 'income', name: 'Wpływ A', order: 0, archived: false, ...META },
  { id: 'E1', kind: 'expense', name: 'Wydatek A', order: 0, archived: false, ...META },
];

function entry(categoryId: string, month: string, amountMinor: number): BudgetPlanEntry {
  return { id: `${categoryId}-${month}`, categoryId, month, amountMinor, currency: 'PLN', ...META };
}

function view(texts: Partial<ProposalRateTexts>, source: BudgetPlanEntry[], replace = false) {
  return buildProposalView({
    sourceYear: 2026,
    categories: CATEGORIES,
    sourceEntries: source,
    targetEntries: [entry('E1', '2027-02', 9_000)],
    texts: { kinds: { income: '', expense: '', savings: '' }, categories: {}, ...texts },
    replaceExisting: replace,
  });
}

describe('parseRate', () => {
  it.each([
    ['', null],
    ['3,5', 350],
    ['-5', -500],
    ['−5', -500],
    ['+2.25 %', 225],
    ['-100', -10_000],
    ['1000', 100_000],
  ])('reads %j as %j', (text, value) => {
    expect(parseRate(text)).toEqual({ ok: true, value });
  });

  it.each(['abc', '-', '1,234', '-100,01', '1000,01'])('rejects %j', (text) => {
    expect(parseRate(text)).toEqual({ ok: false, error: 'invalidRate' });
  });
});

describe('planProposalActualLines', () => {
  it('shortens runs of months and leaves out empty groups', () => {
    expect(
      planProposalActualLines({
        amounts: [],
        actualMonths: ['2026-01', '2026-02', '2026-03', '2026-05', '2026-07', '2026-08'],
        planMonths: ['2026-12'],
        emptyMonths: [],
      }),
    ).toEqual([
      'Z wykonania: styczeń–marzec, maj, lipiec, sierpień.',
      'Z planu, bo miesiąc trwa lub nie ma transakcji: grudzień.',
    ]);
  });
});

describe('buildProposalView', () => {
  const source = [
    entry('I1', '2026-02', 10_000),
    entry('E1', '2026-01', 1_000),
    entry('E1', '2026-02', 1_000),
  ];

  it('sums the plan as it will be after saving, with kept amounts', () => {
    const result = view({ categories: { E1: '10' } }, source);
    if (!result.ok) throw new Error('view');
    expect(result.value.grid.sections[1].totals.total).toBe(1_100 + 9_000);
    expect(result.value.grid.toBeAllocated.months.slice(0, 2)).toEqual([-1_100, 1_000]);
    expect(result.value.deficitMonths).toEqual([0]);

    const replaced = view({ categories: { E1: '10' } }, source, true);
    if (!replaced.ok) throw new Error('view');
    expect(replaced.value.grid.sections[1].totals.total).toBe(2_200);
  });

  it('ignores the rate of a category that has no amounts in the source', () => {
    const result = view({ categories: { E1: 'x' } }, [entry('I1', '2026-01', 1_000)]);
    expect(result.ok).toBe(true);
  });

  it('reports a wrong rate and sums that are too large', () => {
    expect(view({ categories: { E1: 'x' } }, source)).toEqual({ ok: false, error: 'invalidRate' });
    const max = Number.MAX_SAFE_INTEGER;
    expect(view({}, [entry('I1', '2026-01', max), entry('I1', '2026-02', max)])).toEqual({
      ok: false,
      error: 'outOfRange',
    });
  });
});
