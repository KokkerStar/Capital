import type { IsoDate } from '../shared/dates';
import type { CurrencyCode } from '../shared/money';
import type { RecordMeta } from '../shared/record';

export interface AssetClass extends RecordMeta {
  name: string;
  color: string;
  order: number;
  archived: boolean;
}

export interface Holding extends RecordMeta {
  assetClassId: string;
  name: string;
  currency: CurrencyCode;
  note?: string;
  order: number;
  archived: boolean;
}

export interface Valuation extends RecordMeta {
  holdingId: string;
  date: IsoDate;
  amountMinor: number;
  currency: CurrencyCode;
}
