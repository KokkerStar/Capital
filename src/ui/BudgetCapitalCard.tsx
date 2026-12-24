import { lazy, Suspense, useId, useMemo, type JSX } from 'react';
import { usePortfolioSnapshot } from '../app';
import { formatIsoDate, formatMoney, formatShareBp, type PortfolioSnapshot } from '../domain';
import { toAllocationRows } from './dashboardData';
import { budgetTexts, lastValuationText, texts, unvaluedHoldingsText } from './texts';

const AllocationChart = lazy(() => import('./AllocationChart'));

const CHART_SIZE = 160;

function CapitalAllocation({ snapshot }: { snapshot: PortfolioSnapshot }): JSX.Element {
  const rows = useMemo(() => toAllocationRows(snapshot, 'classes'), [snapshot]);

  return (
    <div className="capital-allocation">
      <Suspense fallback={<div className="allocation-chart-placeholder" aria-hidden="true" />}>
        <AllocationChart rows={rows} size={CHART_SIZE} />
      </Suspense>
      <ul className="capital-legend" aria-label={texts.allocationByClassesCaption}>
        {rows.map((row) => (
          <li key={row.id}>
            <span className="color-dot" style={{ backgroundColor: row.color }} aria-hidden="true" />
            <span className="capital-legend-name">{row.name}</span>
            <span className={row.valueMinor < 0 ? 'amount-negative' : undefined}>
              {formatMoney(row.valueMinor, snapshot.currency)}
            </span>
            <span className="capital-legend-share">
              {row.inChart ? formatShareBp(row.shareBp) : texts.shareDash}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Stan kapitału z ostatnich wycen; nie zależy od okresu wybranego na pulpicie (D32). */
export function BudgetCapitalCard({ onGoToClasses }: { onGoToClasses: () => void }): JSX.Element {
  const state = usePortfolioSnapshot();
  const titleId = useId();
  const snapshot = state.state === 'ready' ? state.snapshot : null;

  return (
    <section className="dashboard-card" aria-labelledby={titleId}>
      <div className="capital-header">
        <h3 id={titleId}>{budgetTexts.dashCapitalTitle}</h3>
        {snapshot ? (
          <p className={`capital-total${snapshot.totalMinor < 0 ? ' amount-negative' : ''}`}>
            {formatMoney(snapshot.totalMinor, snapshot.currency)}
          </p>
        ) : null}
      </div>
      {state.state === 'loading' ? <p className="dashboard-note">{texts.loading}</p> : null}
      {state.state === 'error' ? (
        <p className="field-error" role="alert">
          {texts.unknownError}
        </p>
      ) : null}
      {snapshot ? (
        <>
          <p className="dashboard-note">
            {snapshot.lastValuationDate
              ? lastValuationText(formatIsoDate(snapshot.lastValuationDate))
              : texts.noValuationsYet}
          </p>
          {snapshot.chartTotalMinor > 0 ? (
            <CapitalAllocation snapshot={snapshot} />
          ) : (
            <div className="capital-empty">
              <p>{texts.emptyDashboardHint}</p>
              <button type="button" className="btn btn-secondary" onClick={onGoToClasses}>
                {texts.goToClassesButton}
              </button>
            </div>
          )}
          {snapshot.hasNegative ? (
            <p className="dashboard-note">{texts.negativeValuesNote}</p>
          ) : null}
          {snapshot.unvaluedHoldings.length > 0 ? (
            <p className="dashboard-note">
              {unvaluedHoldingsText(snapshot.unvaluedHoldings.map((holding) => holding.name))}
            </p>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
