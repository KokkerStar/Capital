import type { AssetClass, CapitalLink, Holding } from '../domain';
import { budgetTexts } from './texts';

export interface LinkOption {
  /** `class:<id>` albo `holding:<id>`. */
  value: string;
  label: string;
  group: 'classes' | 'holdings';
}

function suffix(archived: boolean): string {
  return archived ? ` ${budgetTexts.planArchivedSuffix}` : '';
}

function byOrder<T extends { order: number }>(a: T, b: T): number {
  return a.order - b.order;
}

export function linkToValue(link: CapitalLink | undefined): string {
  if (!link) {
    return '';
  }
  return 'holdingId' in link ? `holding:${link.holdingId}` : `class:${link.assetClassId}`;
}

export function valueToLink(value: string): CapitalLink | null {
  if (value.startsWith('holding:')) {
    return { holdingId: value.slice('holding:'.length) };
  }
  if (value.startsWith('class:')) {
    return { assetClassId: value.slice('class:'.length) };
  }
  return null;
}

function holdingLabel(holding: Holding, classById: Map<string, AssetClass>): string {
  const className = classById.get(holding.assetClassId)?.name;
  return className ? `${holding.name} (${className})` : holding.name;
}

/** Aktywne klasy i pozycje w kolejności `order`, plus obecny cel, jeśli jest archiwalny. */
export function linkOptions(input: {
  assetClasses: readonly AssetClass[];
  holdings: readonly Holding[];
  current: CapitalLink | undefined;
}): LinkOption[] {
  const { assetClasses, holdings, current } = input;
  const currentValue = linkToValue(current);
  const classById = new Map(assetClasses.map((c) => [c.id, c]));
  const classOrder = (id: string) => classById.get(id)?.order ?? Number.MAX_SAFE_INTEGER;

  const classOptions = [...assetClasses]
    .filter((c) => !c.archived || `class:${c.id}` === currentValue)
    .sort(byOrder)
    .map<LinkOption>((c) => ({
      value: `class:${c.id}`,
      label: `${c.name}${suffix(c.archived)}`,
      group: 'classes',
    }));

  const holdingOptions = [...holdings]
    .filter((h) => !h.archived || `holding:${h.id}` === currentValue)
    .sort((a, b) => classOrder(a.assetClassId) - classOrder(b.assetClassId) || byOrder(a, b))
    .map<LinkOption>((h) => ({
      value: `holding:${h.id}`,
      label: `${holdingLabel(h, classById)}${suffix(h.archived)}`,
      group: 'holdings',
    }));

  return [...classOptions, ...holdingOptions];
}

/** Tekst powiązania, np. „Fundusz A” albo „Pozycja A (Fundusz A)”; undefined, gdy cel nie istnieje. */
export function linkLabel(
  link: CapitalLink | undefined,
  assetClasses: readonly AssetClass[],
  holdings: readonly Holding[],
): string | undefined {
  if (!link) {
    return undefined;
  }
  const classById = new Map(assetClasses.map((c) => [c.id, c]));
  if ('holdingId' in link) {
    const holding = holdings.find((h) => h.id === link.holdingId);
    return holding ? `${holdingLabel(holding, classById)}${suffix(holding.archived)}` : undefined;
  }
  const assetClass = classById.get(link.assetClassId);
  return assetClass ? `${assetClass.name}${suffix(assetClass.archived)}` : undefined;
}
