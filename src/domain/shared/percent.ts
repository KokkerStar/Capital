import { DEFAULT_LOCALE } from './settings';

export function formatShareBp(shareBp: number, locale: string = DEFAULT_LOCALE): string {
  return new Intl.NumberFormat(locale, {
    style: 'percent',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(shareBp / 10000);
}
