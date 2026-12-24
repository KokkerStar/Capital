import { lazy, Suspense, useId, useMemo, useState, type JSX } from 'react';
import { formatIsoDate, formatMoney, formatShareBp } from '../domain';
import { usePortfolioSnapshot } from '../app';
import { CapitalHistoryCard } from './CapitalHistoryCard';
import { DashboardBudgetCharts } from './DashboardBudgetCharts';
import { toAllocationRows, type AllocationMode } from './dashboardData';
import { lastValuationText, texts, unvaluedHoldingsText } from './texts';

const AllocationChart = lazy(() => import('./AllocationChart'));

interface NegativeHoldingRow {
  holdingId: string;
  name: string;
  className: string;
  valueMinor: number;
}

export function DashboardScreen({ onGoToClasses }: { onGoToClasses: () => void }): JSX.Element {
  const snapshotState = usePortfolioSnapshot();
  const [mode, setMode] = useState<AllocationMode>('classes');
  const modeGroupLabelId = useId();
  const modeRadioName = useId();

  const snapshot = snapshotState.state === 'ready' ? snapshotState.snapshot : null;

  const { rows, negativeHoldings, unvaluedNames } = useMemo(() => {
    if (!snapshot) {
      return {
        rows: [],
        negativeHoldings: [] as NegativeHoldingRow[],
        unvaluedNames: [] as string[],
      };
    }

    const negs: NegativeHoldingRow[] = [];
    for (const cls of snapshot.classes) {
      for (const holding of cls.holdings) {
        if (holding.valueMinor < 0) {
          negs.push({
            holdingId: holding.holdingId,
            name: holding.name,
            className: cls.name,
            valueMinor: holding.valueMinor,
          });
        }
      }
    }

    const unvalued = snapshot.unvaluedHoldings.map((item) => item.name);

    return {
      rows: toAllocationRows(snapshot, mode),
      negativeHoldings: negs,
      unvaluedNames: unvalued,
    };
  }, [snapshot, mode]);

  if (snapshotState.state === 'loading') {
    return (
      <p className="status-message" role="status">
        {texts.loading}
      </p>
    );
  }

  if (snapshotState.state === 'error') {
    return (
      <p className="status-message status-error" role="alert">
        {texts.unknownError}
      </p>
    );
  }

  const readySnapshot = snapshotState.snapshot;
  const hasChartData = readySnapshot.chartTotalMinor > 0;
  const hasOutsideChart = negativeHoldings.length > 0 || unvaluedNames.length > 0;
  const tableCaption =
    mode === 'classes' ? texts.allocationByClassesCaption : texts.allocationByHoldingsCaption;

  return (
    <section className="dashboard-screen" aria-labelledby="dashboard-title">
      <h2 id="dashboard-title" className="screen-title">
        {texts.dashboardTitle}
      </h2>

      <div className="dashboard-summary-card">
        <p className="summary-label">{texts.netCapitalLabel}</p>
        <p
          className={`summary-value${readySnapshot.totalMinor < 0 ? ' value-negative' : ''}`}
          data-testid="net-capital"
        >
          {formatMoney(readySnapshot.totalMinor, readySnapshot.currency)}
        </p>
        <p className="summary-date">
          {readySnapshot.lastValuationDate
            ? lastValuationText(formatIsoDate(readySnapshot.lastValuationDate))
            : texts.noValuationsYet}
        </p>
      </div>

      {hasChartData ? (
        <div className="dashboard-allocation-card">
          <div className="allocation-controls">
            <span id={modeGroupLabelId} className="allocation-controls-label">
              {texts.showByLabel}
            </span>
            <div
              className="allocation-radiogroup"
              role="radiogroup"
              aria-labelledby={modeGroupLabelId}
            >
              <label className="radio-option">
                <input
                  type="radio"
                  name={modeRadioName}
                  value="classes"
                  checked={mode === 'classes'}
                  onChange={() => setMode('classes')}
                />
                <span>{texts.showByClasses}</span>
              </label>
              <label className="radio-option">
                <input
                  type="radio"
                  name={modeRadioName}
                  value="holdings"
                  checked={mode === 'holdings'}
                  onChange={() => setMode('holdings')}
                />
                <span>{texts.showByHoldings}</span>
              </label>
            </div>
          </div>

          <div className="allocation-body">
            <Suspense
              fallback={<div className="allocation-chart-placeholder" aria-hidden="true" />}
            >
              <AllocationChart rows={rows} />
            </Suspense>

            <div className="allocation-table-wrap">
              <table className="allocation-table">
                <caption>{tableCaption}</caption>
                <thead>
                  <tr>
                    <th scope="col">{texts.columnName}</th>
                    <th scope="col" className="col-num">
                      {texts.columnAmount}
                    </th>
                    <th scope="col" className="col-num">
                      {texts.columnShare}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <span className="legend-name-cell">
                          <span
                            className="color-dot"
                            style={{ backgroundColor: row.color }}
                            aria-hidden="true"
                          />
                          <span>{row.name}</span>
                        </span>
                      </td>
                      <td className={`col-num${row.valueMinor < 0 ? ' value-negative' : ''}`}>
                        {formatMoney(row.valueMinor, readySnapshot.currency)}
                      </td>
                      <td className="col-num">
                        {row.inChart ? formatShareBp(row.shareBp) : texts.shareDash}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="dashboard-empty-card">
          <p className="empty-hint">{texts.emptyDashboardHint}</p>
          <button type="button" className="btn btn-primary" onClick={onGoToClasses}>
            {texts.goToClassesButton}
          </button>
        </div>
      )}

      <CapitalHistoryCard points={snapshotState.history} currency={readySnapshot.currency} />

      {hasOutsideChart ? (
        <section className="outside-chart-card" aria-labelledby="outside-chart-title">
          <h3 id="outside-chart-title" className="outside-chart-title">
            {texts.outsideChartTitle}
          </h3>

          {negativeHoldings.length > 0 ? (
            <div className="outside-chart-group">
              <ul className="outside-chart-list">
                {negativeHoldings.map((item) => (
                  <li key={item.holdingId} className="outside-chart-item">
                    <div className="outside-chart-item-info">
                      <span className="holding-name">{item.name}</span>
                      <span className="class-badge">{item.className}</span>
                    </div>
                    <span className="holding-value value-negative">
                      {formatMoney(item.valueMinor, readySnapshot.currency)}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="outside-chart-note">{texts.negativeValuesNote}</p>
            </div>
          ) : null}

          {unvaluedNames.length > 0 ? (
            <p className="outside-chart-unvalued">{unvaluedHoldingsText(unvaluedNames)}</p>
          ) : null}
        </section>
      ) : null}

      <DashboardBudgetCharts />
    </section>
  );
}
