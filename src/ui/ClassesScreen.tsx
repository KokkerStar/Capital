import { useId, useMemo, useRef, useState, type JSX } from 'react';
import {
  capitalContributions,
  err,
  latestValuation,
  type AssetClass,
  type AssetClassInput,
  type Holding,
  type Valuation,
} from '../domain';
import {
  useAssetClasses,
  useCapitalService,
  useBudgetCategories,
  useHoldings,
  useToday,
  useTransactions,
  useValuations,
  type CommandResult,
} from '../app';
import { ArchivedSection } from './ArchivedSection';
import { AssetClassForm } from './AssetClassForm';
import { AssetClassItem } from './AssetClassItem';
import { assetClassDeletion, holdingDeletion } from './deletionTargets';
import { texts } from './texts';
import { useDeletion } from './useDeletion';

export function ClassesScreen(): JSX.Element {
  const service = useCapitalService();
  const allClasses = useAssetClasses({ includeArchived: true });
  const allHoldings = useHoldings({ includeArchived: true });
  const allValuations = useValuations();
  const transactions = useTransactions();
  const budgetCategories = useBudgetCategories({ includeArchived: true });
  const today = useToday();
  const [showArchived, setShowArchived] = useState(false);
  const [createClassFailed, setCreateClassFailed] = useState(false);
  const showArchivedId = useId();
  const deletion = useDeletion();
  const listRef = useRef<HTMLDivElement>(null);

  const {
    activeClasses,
    archivedClasses,
    activeHoldingsByClass,
    archivedHoldings,
    classNamesById,
    latestByHolding,
  } = useMemo(() => {
    const classes = allClasses ?? [];
    const holdings = allHoldings ?? [];
    const valuations = allValuations ?? [];

    const activeCls = classes.filter((c) => !c.archived);
    const archivedCls = classes.filter((c) => c.archived);

    const namesMap = new Map<string, string>();
    for (const cls of classes) {
      namesMap.set(cls.id, cls.name);
    }

    const byClass = new Map<string, Holding[]>();
    const archivedHld: Holding[] = [];
    const latestMap = new Map<string, Valuation>();
    for (const holding of holdings) {
      if (holding.archived) {
        archivedHld.push(holding);
      } else {
        const list = byClass.get(holding.assetClassId);
        if (list) {
          list.push(holding);
        } else {
          byClass.set(holding.assetClassId, [holding]);
        }
        const latest = latestValuation(valuations, holding.id);
        if (latest) {
          latestMap.set(holding.id, latest);
        }
      }
    }

    return {
      activeClasses: activeCls,
      archivedClasses: archivedCls,
      activeHoldingsByClass: byClass,
      archivedHoldings: archivedHld,
      classNamesById: namesMap,
      latestByHolding: latestMap,
    };
  }, [allClasses, allHoldings, allValuations]);

  const contributions = useMemo(
    () =>
      capitalContributions({
        transactions: transactions ?? [],
        categories: budgetCategories ?? [],
        holdings: allHoldings ?? [],
        assetClasses: allClasses ?? [],
        asOf: today,
      }),
    [transactions, budgetCategories, allHoldings, allClasses, today],
  );

  async function handleCreateClass(input: AssetClassInput): Promise<CommandResult<AssetClass>> {
    setCreateClassFailed(false);
    try {
      return await service.createAssetClass(input);
    } catch {
      setCreateClassFailed(true);
      return err([]);
    }
  }

  if (allClasses === undefined || allHoldings === undefined || allValuations === undefined) {
    return (
      <p className="status-message" role="status">
        {texts.loading}
      </p>
    );
  }

  return (
    <div className="classes-screen">
      <div className="add-class-card">
        <AssetClassForm
          legend={texts.addClassTitle}
          submitLabel={texts.addClassButton}
          resetOnSuccess
          onSubmit={handleCreateClass}
        />
        {createClassFailed ? (
          <p className="field-error" role="alert">
            {texts.commandError}
          </p>
        ) : null}
      </div>

      <div
        ref={listRef}
        className="classes-list"
        role="group"
        aria-label={texts.classesSectionTitle}
        tabIndex={-1}
      >
        {activeClasses.length === 0 ? (
          <p className="empty-hint">{texts.emptyActiveClasses}</p>
        ) : (
          activeClasses.map((assetClass) => (
            <AssetClassItem
              key={assetClass.id}
              assetClass={assetClass}
              holdings={activeHoldingsByClass.get(assetClass.id) ?? []}
              latestByHolding={latestByHolding}
              contributionMinor={contributions.byClass.get(assetClass.id)}
              contributionsByHolding={contributions.byHolding}
              onUpdateClass={(id, input) => service.updateAssetClass(id, input)}
              onArchiveClass={async (id) => {
                await service.setAssetClassArchived(id, true);
              }}
              onCreateHolding={(input) => service.createHolding(input)}
              onUpdateHolding={(id, input) => service.updateHolding(id, input)}
              onArchiveHolding={async (id) => {
                await service.setHoldingArchived(id, true);
              }}
              deletion={deletion}
              deletionTarget={assetClassDeletion(service, assetClass)}
              onRemoved={() => listRef.current?.focus({ preventScroll: true })}
              holdingDeletionTarget={(holding) => holdingDeletion(service, holding)}
            />
          ))
        )}
      </div>

      <div className="archived-toggle">
        <label htmlFor={showArchivedId} className="checkbox-label">
          <input
            id={showArchivedId}
            type="checkbox"
            checked={showArchived}
            onChange={(event) => setShowArchived(event.target.checked)}
          />
          <span>{texts.showArchivedLabel}</span>
        </label>
      </div>

      {showArchived ? (
        <ArchivedSection
          archivedClasses={archivedClasses}
          archivedHoldings={archivedHoldings}
          classNamesById={classNamesById}
          onRestoreClass={async (id) => {
            await service.setAssetClassArchived(id, false);
          }}
          onRestoreHolding={async (id) => {
            await service.setHoldingArchived(id, false);
          }}
          deletion={deletion}
          classDeletionTarget={(assetClass) => assetClassDeletion(service, assetClass)}
          holdingDeletionTarget={(holding) => holdingDeletion(service, holding)}
        />
      ) : null}
    </div>
  );
}
