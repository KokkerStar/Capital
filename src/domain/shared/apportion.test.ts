import { describe, expect, it } from 'vitest';
import { apportion } from './apportion';

describe('apportion', () => {
  it('distributes total proportionally using largest remainder method', () => {
    expect(apportion([1, 1, 1], 10000)).toEqual([3334, 3333, 3333]);
    expect(apportion([50, 30, 20], 10000)).toEqual([5000, 3000, 2000]);
  });

  it('returns zeros when sum of weights is zero and empty for empty weights', () => {
    expect(apportion([0, 0], 10000)).toEqual([0, 0]);
    expect(apportion([], 10000)).toEqual([]);
  });

  it('breaks remainder ties in favor of lower index', () => {
    expect(apportion([2, 1, 1], 10)).toEqual([5, 3, 2]);
  });

  it('throws RangeError for negative or non-integer weights or total', () => {
    expect(() => apportion([-1, 2], 100)).toThrow(RangeError);
    expect(() => apportion([1.5], 100)).toThrow(RangeError);
    expect(() => apportion([1, 2], -10)).toThrow(RangeError);
    expect(() => apportion([1, 2], 10.5)).toThrow(RangeError);
  });
});
