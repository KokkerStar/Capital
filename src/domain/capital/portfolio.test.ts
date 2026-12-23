import { describe, expect, it } from 'vitest';
import { buildPortfolioSnapshot, latestValuation } from './portfolio';
import type { AssetClass, Holding, Valuation } from './types';

const makeClass = (id: string, order: number, overrides: Partial<AssetClass> = {}): AssetClass => ({
  id,
  name: `Klasa ${id}`,
  color: '#112233',
  order,
  archived: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

const makeHolding = (
  id: string,
  assetClassId: string,
  order: number,
  overrides: Partial<Holding> = {},
): Holding => ({
  id,
  assetClassId,
  name: `Pozycja ${id}`,
  currency: 'PLN',
  order,
  archived: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

const makeValuation = (
  id: string,
  holdingId: string,
  date: string,
  amountMinor: number,
  overrides: Partial<Valuation> = {},
): Valuation => ({
  id,
  holdingId,
  date,
  amountMinor,
  currency: 'PLN',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

function deepFreeze<T>(obj: T): T {
  if (obj !== null && typeof obj === 'object') {
    Object.freeze(obj);
    for (const value of Object.values(obj as Record<string, unknown>)) {
      deepFreeze(value);
    }
  }
  return obj;
}

describe('portfolio', () => {
  describe('latestValuation', () => {
    it('returns undefined when holding has no valuations', () => {
      expect(latestValuation([], 'h1')).toBeUndefined();
    });

    it('picks latest date regardless of input order', () => {
      const older = makeValuation('v1', 'h1', '2026-11-01', 10000);
      const newer = makeValuation('v2', 'h1', '2026-12-01', 12000);
      expect(latestValuation([newer, older], 'h1')).toEqual(newer);
      expect(latestValuation([older, newer], 'h1')).toEqual(newer);
    });

    it('breaks date tie using latest createdAt, then last in array', () => {
      const earlierCreated = makeValuation('v1', 'h1', '2026-12-01', 10000, {
        createdAt: '2026-12-01T08:00:00.000Z',
      });
      const laterCreated = makeValuation('v2', 'h1', '2026-12-01', 15000, {
        createdAt: '2026-12-01T12:00:00.000Z',
      });
      expect(latestValuation([laterCreated, earlierCreated], 'h1')).toEqual(laterCreated);

      const sameTieA = makeValuation('v3', 'h1', '2026-12-01', 15000, {
        createdAt: '2026-12-01T12:00:00.000Z',
      });
      const sameTieB = makeValuation('v4', 'h1', '2026-12-01', 16000, {
        createdAt: '2026-12-01T12:00:00.000Z',
      });
      expect(latestValuation([sameTieA, sameTieB], 'h1')).toEqual(sameTieB);
    });
  });

  describe('buildPortfolioSnapshot', () => {
    it('handles empty portfolio (0 classes)', () => {
      const snapshot = buildPortfolioSnapshot({
        assetClasses: [],
        holdings: [],
        valuations: [],
        currency: 'PLN',
      });

      expect(snapshot).toEqual({
        currency: 'PLN',
        totalMinor: 0,
        chartTotalMinor: 0,
        lastValuationDate: null,
        classes: [],
        unvaluedHoldings: [],
        hasNegative: false,
      });
    });

    it('handles 4 classes with no holdings', () => {
      const classes = [
        makeClass('c3', 3),
        makeClass('c0', 0),
        makeClass('c2', 2),
        makeClass('c1', 1),
      ];
      const snapshot = buildPortfolioSnapshot({
        assetClasses: classes,
        holdings: [],
        valuations: [],
        currency: 'PLN',
      });

      expect(snapshot.classes.map((c) => c.assetClassId)).toEqual(['c0', 'c1', 'c2', 'c3']);
      for (const cls of snapshot.classes) {
        expect(cls.valueMinor).toBe(0);
        expect(cls.shareBp).toBe(0);
        expect(cls.inChart).toBe(false);
        expect(cls.holdings).toEqual([]);
      }
      expect(snapshot.totalMinor).toBe(0);
      expect(snapshot.chartTotalMinor).toBe(0);
      expect(snapshot.lastValuationDate).toBeNull();
    });

    it('computes class and holding shares relative to portfolio chartTotalMinor', () => {
      const classes = [makeClass('A', 0), makeClass('B', 1)];
      const holdings = [
        makeHolding('h1', 'A', 0),
        makeHolding('h2', 'A', 1),
        makeHolding('h3', 'B', 0),
      ];
      const valuations = [
        makeValuation('v1', 'h1', '2026-12-01', 60000),
        makeValuation('v2', 'h2', '2026-12-02', 15000),
        makeValuation('v3', 'h3', '2026-12-03', 25000),
      ];

      const snapshot = buildPortfolioSnapshot({
        assetClasses: classes,
        holdings,
        valuations,
        currency: 'PLN',
      });

      expect(snapshot.totalMinor).toBe(100000);
      expect(snapshot.chartTotalMinor).toBe(100000);
      expect(snapshot.lastValuationDate).toBe('2026-12-03');
      expect(snapshot.hasNegative).toBe(false);
      expect(snapshot.classes[0]?.shareBp).toBe(7500);
      expect(snapshot.classes[1]?.shareBp).toBe(2500);
      expect(snapshot.classes[0]?.holdings.map((h) => h.shareBp)).toEqual([6000, 1500]);
      expect(snapshot.classes[1]?.holdings.map((h) => h.shareBp)).toEqual([2500]);
    });

    it('sums shares to 10000 for three equal holdings across three classes', () => {
      const classes = [makeClass('A', 0), makeClass('B', 1), makeClass('C', 2)];
      const holdings = [
        makeHolding('h1', 'A', 0),
        makeHolding('h2', 'B', 0),
        makeHolding('h3', 'C', 0),
      ];
      const valuations = [
        makeValuation('v1', 'h1', '2026-12-01', 10000),
        makeValuation('v2', 'h2', '2026-12-01', 10000),
        makeValuation('v3', 'h3', '2026-12-01', 10000),
      ];

      const snapshot = buildPortfolioSnapshot({
        assetClasses: classes,
        holdings,
        valuations,
        currency: 'PLN',
      });

      const classShares = snapshot.classes.map((c) => c.shareBp);
      expect(classShares).toEqual([3334, 3333, 3333]);
      expect(classShares.reduce((a, b) => a + b, 0)).toBe(10000);

      const holdingShares = snapshot.classes.flatMap((c) => c.holdings.map((h) => h.shareBp));
      expect(holdingShares).toEqual([3334, 3333, 3333]);
      expect(holdingShares.reduce((a, b) => a + b, 0)).toBe(10000);
    });

    it('uses latest valuation date and value for a holding', () => {
      const classes = [makeClass('A', 0)];
      const holdings = [makeHolding('h1', 'A', 0)];
      const valuations = [
        makeValuation('v1', 'h1', '2026-11-01', 10000),
        makeValuation('v2', 'h1', '2026-12-01', 12000),
      ];

      const snapshot = buildPortfolioSnapshot({
        assetClasses: classes,
        holdings,
        valuations,
        currency: 'PLN',
      });

      expect(snapshot.totalMinor).toBe(12000);
      expect(snapshot.lastValuationDate).toBe('2026-12-01');
    });

    it('handles negative valuation alongside positive valuation', () => {
      const classes = [makeClass('A', 0), makeClass('B', 1)];
      const holdings = [makeHolding('hPos', 'A', 0), makeHolding('hNeg', 'B', 0)];
      const valuations = [
        makeValuation('v1', 'hPos', '2026-12-01', 80000),
        makeValuation('v2', 'hNeg', '2026-12-02', -20000),
      ];

      const snapshot = buildPortfolioSnapshot({
        assetClasses: classes,
        holdings,
        valuations,
        currency: 'PLN',
      });

      expect(snapshot.totalMinor).toBe(60000);
      expect(snapshot.chartTotalMinor).toBe(80000);
      expect(snapshot.hasNegative).toBe(true);
      expect(snapshot.classes[0]?.inChart).toBe(true);
      expect(snapshot.classes[0]?.shareBp).toBe(10000);
      expect(snapshot.classes[1]?.inChart).toBe(false);
      expect(snapshot.classes[1]?.shareBp).toBe(0);
      expect(snapshot.classes[1]?.holdings[0]?.inChart).toBe(false);
      expect(snapshot.classes[1]?.holdings[0]?.shareBp).toBe(0);
    });

    it('tracks unvalued holdings without affecting totals or date', () => {
      const classes = [makeClass('A', 0), makeClass('B', 1)];
      const holdings = [
        makeHolding('hValued', 'A', 0),
        makeHolding('hUnvalued2', 'B', 0),
        makeHolding('hUnvalued1', 'A', 1),
      ];
      const valuations = [makeValuation('v1', 'hValued', '2026-12-05', 50000)];

      const snapshot = buildPortfolioSnapshot({
        assetClasses: classes,
        holdings,
        valuations,
        currency: 'PLN',
      });

      expect(snapshot.totalMinor).toBe(50000);
      expect(snapshot.lastValuationDate).toBe('2026-12-05');
      expect(snapshot.unvaluedHoldings).toEqual([
        { holdingId: 'hUnvalued1', name: 'Pozycja hUnvalued1' },
        { holdingId: 'hUnvalued2', name: 'Pozycja hUnvalued2' },
      ]);
    });

    it('ignores archived classes, archived holdings, and orphan holdings', () => {
      const classes = [makeClass('A', 0), makeClass('ArchivedClass', 1, { archived: true })];
      const holdings = [
        makeHolding('hActive', 'A', 0),
        makeHolding('hArchived', 'A', 1, { archived: true }),
        makeHolding('hInArchivedClass', 'ArchivedClass', 0),
        makeHolding('hOrphan', 'NonExistent', 0),
        makeHolding('hArchivedUnvalued', 'A', 2, { archived: true }),
      ];
      const valuations = [
        makeValuation('v1', 'hActive', '2026-12-01', 10000),
        makeValuation('v2', 'hArchived', '2026-12-10', 99999),
        makeValuation('v3', 'hInArchivedClass', '2026-12-11', 88888),
        makeValuation('v4', 'hOrphan', '2026-12-12', 77777),
      ];

      const snapshot = buildPortfolioSnapshot({
        assetClasses: classes,
        holdings,
        valuations,
        currency: 'PLN',
      });

      expect(snapshot.classes).toHaveLength(1);
      expect(snapshot.totalMinor).toBe(10000);
      expect(snapshot.lastValuationDate).toBe('2026-12-01');
      expect(snapshot.unvaluedHoldings).toEqual([]);
    });

    it('throws RangeError when a valuation currency differs from portfolio currency', () => {
      const classes = [makeClass('A', 0)];
      const holdings = [makeHolding('h1', 'A', 0)];
      const valuations = [makeValuation('v1', 'h1', '2026-12-01', 10000, { currency: 'EUR' })];

      expect(() =>
        buildPortfolioSnapshot({
          assetClasses: classes,
          holdings,
          valuations,
          currency: 'PLN',
        }),
      ).toThrow(RangeError);
    });

    it('does not mutate deeply frozen inputs', () => {
      const input = deepFreeze({
        assetClasses: [makeClass('B', 1), makeClass('A', 0)],
        holdings: [makeHolding('h2', 'A', 1), makeHolding('h1', 'A', 0)],
        valuations: [
          makeValuation('v1', 'h1', '2026-12-01', 30000),
          makeValuation('v2', 'h2', '2026-12-02', 70000),
        ],
        currency: 'PLN',
      });

      const snapshot = buildPortfolioSnapshot(input);
      expect(snapshot.totalMinor).toBe(100000);
      expect(snapshot.classes.map((c) => c.assetClassId)).toEqual(['A', 'B']);
    });

    describe('D11 class shares and chartValueMinor', () => {
      function assertShareInvariants(snapshot: ReturnType<typeof buildPortfolioSnapshot>): void {
        const totalClassShares = snapshot.classes.reduce((sum, cls) => sum + cls.shareBp, 0);
        expect([0, 10000]).toContain(totalClassShares);
        for (const cls of snapshot.classes) {
          const sumHoldingShares = cls.holdings.reduce((sum, h) => sum + h.shareBp, 0);
          expect(cls.shareBp).toBe(sumHoldingShares);
        }
      }

      it('includes class in chart when it has +1000 and -2000 (sole class)', () => {
        const classes = [makeClass('A', 0)];
        const holdings = [makeHolding('h1', 'A', 0), makeHolding('h2', 'A', 1)];
        const valuations = [
          makeValuation('v1', 'h1', '2026-12-01', 1000),
          makeValuation('v2', 'h2', '2026-12-01', -2000),
        ];

        const snapshot = buildPortfolioSnapshot({
          assetClasses: classes,
          holdings,
          valuations,
          currency: 'PLN',
        });

        expect(snapshot.totalMinor).toBe(-1000);
        expect(snapshot.chartTotalMinor).toBe(1000);
        expect(snapshot.classes[0]?.valueMinor).toBe(-1000);
        expect(snapshot.classes[0]?.chartValueMinor).toBe(1000);
        expect(snapshot.classes[0]?.shareBp).toBe(10000);
        expect(snapshot.classes[0]?.inChart).toBe(true);
        assertShareInvariants(snapshot);
      });

      it('computes class shares from positive holdings when another class has a negative holding', () => {
        const classes = [makeClass('A', 0), makeClass('B', 1)];
        const holdings = [
          makeHolding('h1', 'A', 0),
          makeHolding('h2', 'A', 1),
          makeHolding('h3', 'B', 0),
          makeHolding('h4', 'B', 1),
        ];
        const valuations = [
          makeValuation('v1', 'h1', '2026-12-01', 6000),
          makeValuation('v2', 'h2', '2026-12-01', 1500),
          makeValuation('v3', 'h3', '2026-12-01', 2500),
          makeValuation('v4', 'h4', '2026-12-01', -500),
        ];

        const snapshot = buildPortfolioSnapshot({
          assetClasses: classes,
          holdings,
          valuations,
          currency: 'PLN',
        });

        expect(snapshot.classes[0]?.shareBp).toBe(7500);
        expect(snapshot.classes[0]?.chartValueMinor).toBe(7500);
        expect(snapshot.classes[1]?.shareBp).toBe(2500);
        expect(snapshot.classes[1]?.valueMinor).toBe(2000);
        expect(snapshot.classes[1]?.chartValueMinor).toBe(2500);
        assertShareInvariants(snapshot);
      });

      it('sums shares to 10000 for three classes with 1/1/1 holdings and matches holding shares', () => {
        const classes = [makeClass('A', 0), makeClass('B', 1), makeClass('C', 2)];
        const holdings = [
          makeHolding('h1', 'A', 0),
          makeHolding('h2', 'B', 0),
          makeHolding('h3', 'C', 0),
        ];
        const valuations = [
          makeValuation('v1', 'h1', '2026-12-01', 1),
          makeValuation('v2', 'h2', '2026-12-01', 1),
          makeValuation('v3', 'h3', '2026-12-01', 1),
        ];

        const snapshot = buildPortfolioSnapshot({
          assetClasses: classes,
          holdings,
          valuations,
          currency: 'PLN',
        });

        const holdingShares = snapshot.classes.flatMap((c) => c.holdings.map((h) => h.shareBp));
        expect(holdingShares.reduce((a, b) => a + b, 0)).toBe(10000);
        assertShareInvariants(snapshot);
      });

      it('excludes class with only negative holding from chart', () => {
        const classes = [makeClass('A', 0)];
        const holdings = [makeHolding('h1', 'A', 0)];
        const valuations = [makeValuation('v1', 'h1', '2026-12-01', -5000)];

        const snapshot = buildPortfolioSnapshot({
          assetClasses: classes,
          holdings,
          valuations,
          currency: 'PLN',
        });

        expect(snapshot.classes[0]?.chartValueMinor).toBe(0);
        expect(snapshot.classes[0]?.shareBp).toBe(0);
        expect(snapshot.classes[0]?.inChart).toBe(false);
        assertShareInvariants(snapshot);
      });
    });
  });
});
