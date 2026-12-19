import type { AssetClass } from './types';

export const DEFAULT_ASSET_CLASSES: ReadonlyArray<Pick<AssetClass, 'name' | 'color' | 'order'>> =
  Object.freeze([
    Object.freeze({ name: 'Akcje', color: '#2563eb', order: 0 }),
    Object.freeze({ name: 'Obligacje', color: '#16a34a', order: 1 }),
    Object.freeze({ name: 'Krypto', color: '#f59e0b', order: 2 }),
    Object.freeze({ name: 'Gotówka', color: '#64748b', order: 3 }),
  ]);
