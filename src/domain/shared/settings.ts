import type { BudgetSettings } from '../budget/types';
import type { CurrencyCode } from './money';

export interface AppSettings {
  id: 'app';
  baseCurrency: CurrencyCode;
  locale: string;
  schemaVersion: number;
  /** Ustawienia budżetu (D16). Brak = wartości domyślne liczone w `app/`. */
  budget?: BudgetSettings;
}

export const DEFAULT_LOCALE: string = 'pl-PL';
