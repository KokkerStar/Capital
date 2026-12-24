import { lazy, Suspense, useId, type JSX } from 'react';
import { formatIsoDate, formatMoney, type CapitalHistoryPoint, type CurrencyCode } from '../domain';
import { texts } from './texts';

const CapitalHistoryChart = lazy(() => import('./CapitalHistoryChart'));

/** Kapitał netto w czasie, z całej historii wycen (D39). */
export function CapitalHistoryCard({
  points,
  currency,
}: {
  points: readonly CapitalHistoryPoint[];
  currency: CurrencyCode;
}): JSX.Element | null {
  const titleId = useId();

  if (points.length === 0) {
    return null;
  }

  return (
    <section className="dashboard-card capital-history" aria-labelledby={titleId}>
      <h3 id={titleId}>{texts.capitalHistoryTitle}</h3>
      {points.length === 1 ? (
        <p className="capital-history-hint">{texts.capitalHistoryHint}</p>
      ) : (
        <>
          <div className="capital-history-chart" aria-hidden="true" data-testid="capital-history">
            <Suspense fallback={null}>
              <CapitalHistoryChart points={points} currency={currency} />
            </Suspense>
          </div>
          <div className="sr-only">
            <table>
              <caption>{texts.capitalHistoryTitle}</caption>
              <thead>
                <tr>
                  <th scope="col">{texts.valuationDateLabel}</th>
                  <th scope="col">{texts.netCapitalLabel}</th>
                </tr>
              </thead>
              <tbody>
                {points.map((point) => (
                  <tr key={point.date}>
                    <th scope="row">{formatIsoDate(point.date)}</th>
                    <td>{formatMoney(point.totalMinor, currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
