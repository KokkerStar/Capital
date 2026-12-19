import { describe, expect, it } from 'vitest';
import { formatShareBp } from './percent';

describe('formatShareBp', () => {
  it('formats basis points as percentage with 2 decimal places in pl-PL', () => {
    expect(formatShareBp(1234)).toBe('12,34%');
    expect(formatShareBp(10000)).toBe('100,00%');
    expect(formatShareBp(0)).toBe('0,00%');
    expect(formatShareBp(1)).toBe('0,01%');
    expect(formatShareBp(3333)).toBe('33,33%');
  });

  it('respects custom locale', () => {
    expect(formatShareBp(1234, 'en-US')).toBe('12.34%');
  });
});
