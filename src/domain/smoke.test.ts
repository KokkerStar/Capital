import { describe, expect, it } from 'vitest';

describe('domain environment', () => {
  it('runs without DOM', () => {
    expect(typeof window).toBe('undefined');
  });
});
