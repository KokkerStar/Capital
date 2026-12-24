import { describe, expect, it } from 'vitest';
import { FIXTURE_CATEGORIES } from '../budget/test-fixtures';
import { categoryKeyId, normalizeCategoryName, suggestCategoryResolutions } from './categories';

describe('normalizeCategoryName', () => {
  it('trims and collapses whitespace', () => {
    expect(normalizeCategoryName('  Wydatek \u00a0  B ')).toBe('Wydatek B');
  });
});

describe('categoryKeyId', () => {
  it('ignores case and extra spaces but keeps the kind', () => {
    expect(categoryKeyId({ kind: 'expense', name: 'wydatek  b' })).toBe(
      categoryKeyId({ kind: 'expense', name: ' WYDATEK B' }),
    );
    expect(categoryKeyId({ kind: 'expense', name: 'Pozycja A' })).not.toBe(
      categoryKeyId({ kind: 'income', name: 'Pozycja A' }),
    );
  });
});

describe('suggestCategoryResolutions', () => {
  it('matches active categories of the same kind, otherwise suggests create', () => {
    const keys = [
      { kind: 'expense', name: 'wydatek a' },
      { kind: 'income', name: 'Wydatek B' },
      { kind: 'expense', name: 'Wydatek C' },
      { kind: 'savings', name: 'Oszczędność Z' },
    ] as const;
    const result = suggestCategoryResolutions(keys, FIXTURE_CATEGORIES);
    expect(result.get(categoryKeyId(keys[0]))).toEqual({ action: 'existing', categoryId: 'E1' });
    expect(result.get(categoryKeyId(keys[1]))).toEqual({ action: 'create' });
    expect(result.get(categoryKeyId(keys[2]))).toEqual({ action: 'create' }); // E3 jest zarchiwizowana
    expect(result.get(categoryKeyId(keys[3]))).toEqual({ action: 'create' });
    expect(result.size).toBe(4);
  });
});
