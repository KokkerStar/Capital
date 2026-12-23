import { describe, expect, it } from 'vitest';
import { pluralPl, type PluralForms } from './plural';

const POZYCJA: PluralForms = {
  one: 'pozycja',
  few: 'pozycje',
  many: 'pozycji',
};

describe('pluralPl', () => {
  it.each([
    [1, '1 pozycja'],
    [2, '2 pozycje'],
    [4, '4 pozycje'],
    [5, '5 pozycji'],
    [12, '12 pozycji'],
    [22, '22 pozycje'],
    [25, '25 pozycji'],
    [0, '0 pozycji'],
  ])('formats %i as %s', (count, expected) => {
    expect(pluralPl(count, POZYCJA)).toBe(expected);
  });
});
