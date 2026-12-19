import { describe, expect, it } from 'vitest';
import type { PortfolioSnapshot } from '../domain';
import { toAllocationRows } from './dashboardData';

const snapshotWithNegative: PortfolioSnapshot = {
  currency: 'PLN',
  totalMinor: 95000,
  chartTotalMinor: 100000,
  lastValuationDate: '2026-12-19',
  hasNegative: true,
  unvaluedHoldingIds: [],
  classes: [
    {
      assetClassId: 'c1',
      name: 'Akcje',
      color: '#2563eb',
      valueMinor: 75000,
      chartValueMinor: 75000,
      shareBp: 7500,
      inChart: true,
      holdings: [
        { holdingId: 'h1', name: 'ETF World', valueMinor: 60000, shareBp: 6000, inChart: true },
        { holdingId: 'h2', name: 'WIG20', valueMinor: 15000, shareBp: 1500, inChart: true },
      ],
    },
    {
      assetClassId: 'c2',
      name: 'Gotówka',
      color: '#16a34a',
      valueMinor: 20000,
      chartValueMinor: 25000,
      shareBp: 2500,
      inChart: true,
      holdings: [
        { holdingId: 'h3', name: 'Konto', valueMinor: 25000, shareBp: 2500, inChart: true },
        { holdingId: 'h4', name: 'Karta kredytowa', valueMinor: -5000, shareBp: 0, inChart: false },
      ],
    },
    {
      assetClassId: 'c3',
      name: 'Krypto',
      color: '#f59e0b',
      valueMinor: 0,
      chartValueMinor: 0,
      shareBp: 0,
      inChart: false,
      holdings: [],
    },
  ],
};

describe('toAllocationRows', () => {
  it('maps classes preserving order, net valueMinor, chartValueMinor, and shareBp', () => {
    const rows = toAllocationRows(snapshotWithNegative, 'classes');

    expect(rows).toEqual([
      {
        id: 'c1',
        name: 'Akcje',
        color: '#2563eb',
        valueMinor: 75000,
        chartValueMinor: 75000,
        shareBp: 7500,
        inChart: true,
      },
      {
        id: 'c2',
        name: 'Gotówka',
        color: '#16a34a',
        valueMinor: 20000,
        chartValueMinor: 25000,
        shareBp: 2500,
        inChart: true,
      },
      {
        id: 'c3',
        name: 'Krypto',
        color: '#f59e0b',
        valueMinor: 0,
        chartValueMinor: 0,
        shareBp: 0,
        inChart: false,
      },
    ]);
  });

  it('maps only inChart holdings in class/holding order with parent class color', () => {
    const rows = toAllocationRows(snapshotWithNegative, 'holdings');

    expect(rows).toEqual([
      {
        id: 'h1',
        name: 'ETF World',
        color: '#2563eb',
        valueMinor: 60000,
        chartValueMinor: 60000,
        shareBp: 6000,
        inChart: true,
      },
      {
        id: 'h2',
        name: 'WIG20',
        color: '#2563eb',
        valueMinor: 15000,
        chartValueMinor: 15000,
        shareBp: 1500,
        inChart: true,
      },
      {
        id: 'h3',
        name: 'Konto',
        color: '#16a34a',
        valueMinor: 25000,
        chartValueMinor: 25000,
        shareBp: 2500,
        inChart: true,
      },
    ]);
    expect(rows.some((r) => r.id === 'h4')).toBe(false);
  });
});
