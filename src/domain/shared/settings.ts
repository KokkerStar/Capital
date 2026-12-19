import type { CurrencyCode } from './money';

export interface AppSettings {
  id: 'app';
  baseCurrency: CurrencyCode;
  locale: string;
  schemaVersion: number;
}

export const DEFAULT_LOCALE: string = 'pl-PL';
