import { describe, expect, it } from 'vitest';
import { err, ok } from '../shared/result';
import { validateAssetClass, validateHolding, validateValuation } from './validation';

describe('validation', () => {
  describe('validateAssetClass', () => {
    it('collects multiple issues at once', () => {
      expect(validateAssetClass({ name: '  ', color: 'red' })).toEqual(
        err([
          { field: 'name', code: 'required' },
          { field: 'color', code: 'invalidColor' },
        ]),
      );
    });

    it('rejects name longer than 60 characters', () => {
      expect(validateAssetClass({ name: 'a'.repeat(61), color: '#112233' })).toEqual(
        err([{ field: 'name', code: 'tooLong' }]),
      );
    });

    it('trims name and accepts uppercase/lowercase hex color', () => {
      expect(validateAssetClass({ name: ' Akcje ', color: '#AABBCC' })).toEqual(
        ok({ name: 'Akcje', color: '#AABBCC' }),
      );
    });
  });

  describe('validateHolding', () => {
    it('normalizes whitespace-only note to undefined', () => {
      expect(
        validateHolding({
          assetClassId: 'cls-1',
          name: ' ETF World ',
          currency: 'PLN',
          note: '   ',
        }),
      ).toEqual(
        ok({
          assetClassId: 'cls-1',
          name: 'ETF World',
          currency: 'PLN',
          note: undefined,
        }),
      );
    });

    it('rejects invalid currency, empty assetClassId, and too-long note', () => {
      expect(
        validateHolding({
          assetClassId: '   ',
          name: 'Konto',
          currency: 'pln',
          note: 'x'.repeat(501),
        }),
      ).toEqual(
        err([
          { field: 'assetClassId', code: 'required' },
          { field: 'currency', code: 'invalidCurrency' },
          { field: 'note', code: 'tooLong' },
        ]),
      );
    });
  });

  describe('validateValuation', () => {
    it('allows negative minor amounts (D6)', () => {
      expect(
        validateValuation(
          { date: '2026-12-19', amountMinor: -100000, currency: 'PLN' },
          { currency: 'PLN' },
        ),
      ).toEqual(ok({ date: '2026-12-19', amountMinor: -100000, currency: 'PLN' }));
    });

    it('rejects non-integer amountMinor', () => {
      expect(
        validateValuation(
          { date: '2026-12-19', amountMinor: 1.5, currency: 'PLN' },
          { currency: 'PLN' },
        ),
      ).toEqual(err([{ field: 'amountMinor', code: 'invalidAmount' }]));
    });

    it('rejects invalid calendar date', () => {
      expect(
        validateValuation(
          { date: '2026-02-30', amountMinor: 1000, currency: 'PLN' },
          { currency: 'PLN' },
        ),
      ).toEqual(err([{ field: 'date', code: 'invalidDate' }]));
    });

    it('rejects currency mismatch with holding currency', () => {
      expect(
        validateValuation(
          { date: '2026-12-19', amountMinor: 1000, currency: 'EUR' },
          { currency: 'PLN' },
        ),
      ).toEqual(err([{ field: 'currency', code: 'currencyMismatch' }]));
    });
  });
});
