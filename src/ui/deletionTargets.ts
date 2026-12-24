import type { AssetClass, BudgetCategory, Holding } from '../domain';
import type {
  AssetClassUsage,
  CapitalService,
  CategoryUsage,
  DeletionResult,
  HoldingUsage,
} from '../app';
import { assetClassInUseText, categoryInUseText, deleteQuestion, holdingInUseText } from './texts';
import type { DeletionCheck, DeletionTarget } from './useDeletion';

function makeTarget<U>(
  key: string,
  describe: (usage: U) => DeletionCheck,
  readUsage: () => Promise<U>,
  remove: () => Promise<DeletionResult<U>>,
): DeletionTarget {
  return {
    key,
    check: async () => describe(await readUsage()),
    async remove() {
      const result = await remove();
      return result.status === 'inUse' ? describe(result.usage) : result.status;
    },
  };
}

export function categoryDeletion(
  service: CapitalService,
  category: BudgetCategory,
): DeletionTarget {
  return makeTarget<CategoryUsage>(
    `category:${category.id}`,
    (usage) =>
      usage.transactions > 0
        ? { blocked: true, text: categoryInUseText(usage.transactions) }
        : { blocked: false, text: deleteQuestion(category.name, usage.planEntries) },
    () => service.getBudgetCategoryUsage(category.id),
    () => service.deleteBudgetCategory(category.id),
  );
}

export function holdingDeletion(service: CapitalService, holding: Holding): DeletionTarget {
  return makeTarget<HoldingUsage>(
    `holding:${holding.id}`,
    (usage) =>
      usage.valuations > 0 || usage.linkedCategories > 0
        ? { blocked: true, text: holdingInUseText(usage) }
        : { blocked: false, text: deleteQuestion(holding.name) },
    () => service.getHoldingUsage(holding.id),
    () => service.deleteHolding(holding.id),
  );
}

export function assetClassDeletion(
  service: CapitalService,
  assetClass: AssetClass,
): DeletionTarget {
  return makeTarget<AssetClassUsage>(
    `class:${assetClass.id}`,
    (usage) =>
      usage.holdings > 0 || usage.linkedCategories > 0
        ? { blocked: true, text: assetClassInUseText(usage) }
        : { blocked: false, text: deleteQuestion(assetClass.name) },
    () => service.getAssetClassUsage(assetClass.id),
    () => service.deleteAssetClass(assetClass.id),
  );
}
