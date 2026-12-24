import { describe, expect, it } from 'vitest';
import { buildCapitalHistory } from './history';
import { buildPortfolioSnapshot } from './portfolio';
import type { AssetClass, Holding, Valuation } from './types';

const meta = { createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' };

const makeClass = (id: string, archived = false): AssetClass => ({
  ...meta,
  id,
  name: id,
  color: '#112233',
  order: 0,
  archived,
});

const makeHolding = (id: string, assetClassId: string, archived = false): Holding => ({
  ...meta,
  id,
  assetClassId,
  name: id,
  currency: 'PLN',
  order: 0,
  archived,
});

const makeValuation = (
  holdingId: string,
  date: string,
  amountMinor: number,
  overrides: Partial<Valuation> = {},
): Valuation => ({
  ...meta,
  id: `${holdingId}-${date}-${amountMinor}`,
  holdingId,
  date,
  amountMinor,
  currency: 'PLN',
  ...overrides,
});

const assetClasses = [makeClass('c1'), makeClass('c2', true)];
const holdings = [
  makeHolding('a', 'c1'),
  makeHolding('b', 'c1'),
  makeHolding('archived', 'c1', true),
  makeHolding('inArchivedClass', 'c2'),
];
const history = (valuations: Valuation[]) =>
  buildCapitalHistory({ assetClasses, holdings, valuations, currency: 'PLN' });

describe('buildCapitalHistory', () => {
  it('returns no points without valuations', () => {
    expect(history([])).toEqual([]);
  });

  it('carries the last value forward and counts a holding from its first valuation', () => {
    expect(
      history([
        makeValuation('b', '2026-02-10', 5000),
        makeValuation('a', '2026-03-01', 12000),
        makeValuation('a', '2026-01-05', 10000),
      ]),
    ).toEqual([
      { date: '2026-01-05', totalMinor: 10000 },
      { date: '2026-02-10', totalMinor: 15000 },
      { date: '2026-03-01', totalMinor: 17000 },
    ]);
  });

  it('gives one point per day and uses the most recently created valuation of that day', () => {
    expect(
      history([
        makeValuation('a', '2026-01-05', 300, { createdAt: '2026-01-05T12:00:00.000Z' }),
        makeValuation('a', '2026-01-05', 100, { createdAt: '2026-01-05T08:00:00.000Z' }),
        makeValuation('b', '2026-01-05', 50),
      ]),
    ).toEqual([{ date: '2026-01-05', totalMinor: 350 }]);
  });

  it('subtracts negative values', () => {
    expect(
      history([makeValuation('a', '2026-01-05', 1000), makeValuation('b', '2026-01-06', -4000)]),
    ).toEqual([
      { date: '2026-01-05', totalMinor: 1000 },
      { date: '2026-01-06', totalMinor: -3000 },
    ]);
  });

  it('skips archived holdings and classes, so the last point equals the net capital', () => {
    const valuations = [
      makeValuation('a', '2026-01-05', 1000),
      makeValuation('archived', '2026-01-06', 7000),
      makeValuation('inArchivedClass', '2026-01-07', 9000),
      makeValuation('a', '2026-01-08', 1500),
      makeValuation('b', '2026-01-08', -200),
    ];
    const points = history(valuations);
    const snapshot = buildPortfolioSnapshot({
      assetClasses,
      holdings,
      valuations,
      currency: 'PLN',
    });

    expect(points.map((point) => point.date)).toEqual(['2026-01-05', '2026-01-08']);
    expect(points.at(-1)?.totalMinor).toBe(snapshot.totalMinor);
  });

  it('rejects a valuation in another currency', () => {
    expect(() => history([makeValuation('a', '2026-01-05', 1, { currency: 'EUR' })])).toThrow(
      RangeError,
    );
  });
});
