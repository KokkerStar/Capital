import { describe, expect, it } from 'vitest';
import type { AssetClass, Holding } from '../domain';
import { linkLabel, linkOptions, linkToValue, valueToLink } from './capitalLinkData';

const META = { createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' };

function cls(id: string, name: string, order: number, archived = false): AssetClass {
  return { id, name, color: '#000000', order, archived, ...META };
}

function hold(
  id: string,
  assetClassId: string,
  name: string,
  order: number,
  archived = false,
): Holding {
  return { id, assetClassId, name, currency: 'PLN', order, archived, ...META };
}

const classes = [
  cls('B', 'Fundusz B', 1),
  cls('A', 'Fundusz A', 0),
  cls('Z', 'Fundusz Z', 2, true),
];
const holdings = [
  hold('h2', 'B', 'Pozycja C', 0),
  hold('h1', 'A', 'Pozycja B', 1),
  hold('h0', 'A', 'Pozycja A', 0),
  hold('hx', 'A', 'Pozycja X', 2, true),
];

describe('linkOptions', () => {
  it('lists active classes and holdings in order with the class in holding labels', () => {
    expect(linkOptions({ assetClasses: classes, holdings, current: undefined })).toEqual([
      { value: 'class:A', label: 'Fundusz A', group: 'classes' },
      { value: 'class:B', label: 'Fundusz B', group: 'classes' },
      { value: 'holding:h0', label: 'Pozycja A (Fundusz A)', group: 'holdings' },
      { value: 'holding:h1', label: 'Pozycja B (Fundusz A)', group: 'holdings' },
      { value: 'holding:h2', label: 'Pozycja C (Fundusz B)', group: 'holdings' },
    ]);
  });

  it('keeps the current archived target marked as archived', () => {
    const withHolding = linkOptions({
      assetClasses: classes,
      holdings,
      current: { holdingId: 'hx' },
    });
    const withClass = linkOptions({
      assetClasses: classes,
      holdings,
      current: { assetClassId: 'Z' },
    });

    expect(withHolding.map((o) => o.label)).toContain('Pozycja X (Fundusz A) (archiwum)');
    expect(withClass.map((o) => o.label)).toContain('Fundusz Z (archiwum)');
  });
});

describe('linkToValue / valueToLink', () => {
  it('round-trips links and maps empty to null', () => {
    expect(valueToLink(linkToValue({ holdingId: 'h1' }))).toEqual({ holdingId: 'h1' });
    expect(valueToLink(linkToValue({ assetClassId: 'A' }))).toEqual({ assetClassId: 'A' });
    expect(linkToValue(undefined)).toBe('');
    expect(valueToLink('')).toBeNull();
  });
});

describe('linkLabel', () => {
  it('describes holdings with their class and returns undefined for missing targets', () => {
    expect(linkLabel({ holdingId: 'h0' }, classes, holdings)).toBe('Pozycja A (Fundusz A)');
    expect(linkLabel({ assetClassId: 'B' }, classes, holdings)).toBe('Fundusz B');
    expect(linkLabel({ holdingId: 'gone' }, classes, holdings)).toBeUndefined();
    expect(linkLabel(undefined, classes, holdings)).toBeUndefined();
  });
});
