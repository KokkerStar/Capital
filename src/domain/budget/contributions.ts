import type { AssetClass, Holding } from '../capital/types';
import { compareIsoDate, type IsoDate } from '../shared/dates';
import { sumMinor } from '../shared/money';
import type { BudgetCategory, Transaction } from './types';

export type CapitalLink = { assetClassId: string } | { holdingId: string };

/** Powiązanie kategorii; przy obu polach ustawionych (dane spoza aplikacji) wygrywa pozycja. */
export function categoryLink(category: BudgetCategory): CapitalLink | undefined {
  if (category.linkedHoldingId !== undefined) {
    return { holdingId: category.linkedHoldingId };
  }
  if (category.linkedAssetClassId !== undefined) {
    return { assetClassId: category.linkedAssetClassId };
  }
  return undefined;
}

export interface CapitalContributions {
  /** Wpłaty z kategorii powiązanych z pozycją. */
  byHolding: ReadonlyMap<string, number>;
  /** Wpłaty z kategorii powiązanych z klasą + suma wpłat na jej pozycje. */
  byClass: ReadonlyMap<string, number>;
  /** Wszystkie policzone wpłaty. */
  totalMinor: number;
}

function push(map: Map<string, number[]>, key: string, amount: number): void {
  const list = map.get(key);
  if (list) {
    list.push(amount);
  } else {
    map.set(key, [amount]);
  }
}

function sumAll(map: Map<string, number[]>): Map<string, number> {
  return new Map([...map].map(([key, values]) => [key, sumMinor(values)]));
}

/**
 * Wpłaty na kapitał (D20): transakcje oszczędności z datą ≤ `asOf` w kategoriach powiązanych
 * z istniejącą klasą albo pozycją. Wpłata na pozycję liczy się też do jej bieżącej klasy.
 */
export function capitalContributions(input: {
  transactions: readonly Transaction[];
  categories: readonly BudgetCategory[];
  holdings: readonly Holding[];
  assetClasses: readonly AssetClass[];
  asOf: IsoDate;
}): CapitalContributions {
  const { transactions, categories, holdings, assetClasses, asOf } = input;
  const linkByCategory = new Map<string, CapitalLink>();
  for (const category of categories) {
    const link = categoryLink(category);
    if (link) {
      linkByCategory.set(category.id, link);
    }
  }
  const classIds = new Set(assetClasses.map((assetClass) => assetClass.id));
  const classByHolding = new Map(holdings.map((holding) => [holding.id, holding.assetClassId]));

  const byHolding = new Map<string, number[]>();
  const byClass = new Map<string, number[]>();
  const counted: number[] = [];

  for (const tx of transactions) {
    if (tx.kind !== 'savings' || compareIsoDate(tx.date, asOf) > 0) {
      continue;
    }
    const link = linkByCategory.get(tx.categoryId);
    if (!link) {
      continue;
    }
    if ('holdingId' in link) {
      const classId = classByHolding.get(link.holdingId);
      if (classId === undefined) {
        continue;
      }
      push(byHolding, link.holdingId, tx.amountMinor);
      push(byClass, classId, tx.amountMinor);
    } else {
      if (!classIds.has(link.assetClassId)) {
        continue;
      }
      push(byClass, link.assetClassId, tx.amountMinor);
    }
    counted.push(tx.amountMinor);
  }

  return { byHolding: sumAll(byHolding), byClass: sumAll(byClass), totalMinor: sumMinor(counted) };
}
