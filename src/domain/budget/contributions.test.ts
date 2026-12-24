import { describe, expect, it } from 'vitest';
import type { AssetClass, Holding } from '../capital/types';
import { capitalContributions, categoryLink } from './contributions';
import type { BudgetCategory, BudgetKind, Transaction } from './types';

const META = { createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' };

const classes: AssetClass[] = [
  { id: 'A1', name: 'Fundusz A', color: '#000000', order: 0, archived: false, ...META },
  { id: 'A2', name: 'Fundusz B', color: '#111111', order: 1, archived: false, ...META },
];
const holdings: Holding[] = [
  {
    id: 'H1',
    assetClassId: 'A1',
    name: 'Pozycja A',
    currency: 'PLN',
    order: 0,
    archived: false,
    ...META,
  },
  {
    id: 'H2',
    assetClassId: 'A1',
    name: 'Pozycja B',
    currency: 'PLN',
    order: 1,
    archived: true,
    ...META,
  },
];

function cat(
  id: string,
  link: Partial<BudgetCategory> = {},
  kind: BudgetKind = 'savings',
): BudgetCategory {
  return { id, kind, name: id, order: 0, archived: false, ...META, ...link };
}

let seq = 0;
function tx(
  categoryId: string,
  amountMinor: number,
  date = '2026-12-10',
  kind: BudgetKind = 'savings',
): Transaction {
  seq += 1;
  return { id: `t${seq}`, date, kind, categoryId, amountMinor, currency: 'PLN', ...META };
}

function run(categories: BudgetCategory[], transactions: Transaction[], asOf = '2026-12-24') {
  return capitalContributions({ transactions, categories, holdings, assetClasses: classes, asOf });
}

describe('capitalContributions', () => {
  it('counts a holding-linked saving for the holding and its class', () => {
    const result = run([cat('C', { linkedHoldingId: 'H1' })], [tx('C', 50_000), tx('C', 1_000)]);

    expect(result.byHolding.get('H1')).toBe(51_000);
    expect(result.byClass.get('A1')).toBe(51_000);
    expect(result.totalMinor).toBe(51_000);
  });

  it('counts a class-linked saving only for the class', () => {
    const result = run(
      [cat('C', { linkedHoldingId: 'H1' }), cat('D', { linkedAssetClassId: 'A1' })],
      [tx('C', 500), tx('D', 300)],
    );

    expect(result.byHolding.get('H1')).toBe(500);
    expect(result.byClass.get('A1')).toBe(800);
    expect(result.byHolding.size).toBe(1);
  });

  it('ignores future dates, non-savings transactions and unlinked categories', () => {
    const result = run(
      [
        cat('C', { linkedHoldingId: 'H1' }),
        cat('E', { linkedHoldingId: 'H1' }, 'expense'),
        cat('U'),
      ],
      [
        tx('C', 100, '2026-12-25'),
        tx('C', 7, '2026-12-24'),
        tx('E', 200, '2026-12-01', 'expense'),
        tx('U', 300),
      ],
    );

    expect(result.byHolding.get('H1')).toBe(7);
    expect(result.totalMinor).toBe(7);
  });

  it('skips links to missing holdings or classes without throwing', () => {
    const result = run(
      [cat('C', { linkedHoldingId: 'gone' }), cat('D', { linkedAssetClassId: 'gone' })],
      [tx('C', 100), tx('D', 200)],
    );

    expect(result.byHolding.size).toBe(0);
    expect(result.byClass.size).toBe(0);
    expect(result.totalMinor).toBe(0);
  });

  it('counts archived categories and archived holdings', () => {
    const result = run([cat('C', { linkedHoldingId: 'H2', archived: true })], [tx('C', 900)]);

    expect(result.byHolding.get('H2')).toBe(900);
    expect(result.byClass.get('A1')).toBe(900);
  });
});

describe('categoryLink', () => {
  it('prefers the holding when both fields are set', () => {
    expect(categoryLink(cat('C', { linkedHoldingId: 'H1', linkedAssetClassId: 'A2' }))).toEqual({
      holdingId: 'H1',
    });
    expect(categoryLink(cat('D', { linkedAssetClassId: 'A2' }))).toEqual({ assetClassId: 'A2' });
    expect(categoryLink(cat('U'))).toBeUndefined();
  });
});
