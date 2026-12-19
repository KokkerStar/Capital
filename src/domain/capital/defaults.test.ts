import { describe, expect, it } from 'vitest';
import { DEFAULT_ASSET_CLASSES } from './defaults';

describe('DEFAULT_ASSET_CLASSES', () => {
  it('contains 4 default classes in order 0-3 with unique hex colors', () => {
    expect(DEFAULT_ASSET_CLASSES).toHaveLength(4);
    expect(DEFAULT_ASSET_CLASSES.map((c) => c.name)).toEqual([
      'Akcje',
      'Obligacje',
      'Krypto',
      'Gotówka',
    ]);
    expect(DEFAULT_ASSET_CLASSES.map((c) => c.order)).toEqual([0, 1, 2, 3]);

    const colors = DEFAULT_ASSET_CLASSES.map((c) => c.color);
    for (const color of colors) {
      expect(color).toMatch(/^#[0-9a-fA-F]{6}$/);
    }
    expect(new Set(colors).size).toBe(4);
  });
});
