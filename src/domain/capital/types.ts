import type { IsoDate } from '../shared/dates';
import type { CurrencyCode } from '../shared/money';

interface RecordMeta {
  id: string;
  createdAt: string;
  updatedAt: string;
  importBatchId?: string;
}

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
