import { lazy, Suspense, useId, type JSX } from 'react';
import { BASE_CURRENCY, formatMoney, type BudgetKind, type MonthlyAmounts } from '../domain';
import { budgetTexts, monthLabel } from './texts';

const BudgetMonthsChart = lazy(() => import('./BudgetMonthsChart'));

const KINDS: readonly BudgetKind[] = ['income', 'expense', 'savings'];

/** Wykonanie na tle planu w miesiącach całego wybranego roku (D36). */
export function BudgetMonthsCard({
  year,
  months,
  title = `${budgetTexts.dashMonthsTitle} ${year}`,
}: {
  year: number;
  months: readonly MonthlyAmounts[];
  title?: string;
}): JSX.Element | null {
  const titleId = useId();

  if (months.every((row) => KINDS.every((k) => row.tracked[k] === 0 && row.budget[k] === 0))) {
    return null;
  }

  return (
    <section className="dashboard-card" aria-labelledby={titleId}>
      <h3 id={titleId}>{title}</h3>
      <p className="dashboard-note">{budgetTexts.dashMonthsLegend}</p>
      <ul className="months-legend" aria-hidden="true">
        {KINDS.map((kind) => (
          <li key={kind}>
            <span className="color-dot" style={{ backgroundColor: `var(--chart-${kind})` }} />
            {budgetTexts.kindTitles[kind]}
          </li>
        ))}
      </ul>
      <div className="months-chart" aria-hidden="true" data-testid="budget-months">
        <Suspense fallback={null}>
          <BudgetMonthsChart months={months} />
        </Suspense>
      </div>
      <div className="sr-only">
        <table>
          <caption>{title}</caption>
          <thead>
            <tr>
              <th scope="col">{budgetTexts.dashColMonth}</th>
              {KINDS.flatMap((kind) => [
                <th key={kind} scope="col">
                  {budgetTexts.kindTitles[kind]}
                </th>,
                <th key={`${kind}-plan`} scope="col">
                  {budgetTexts.kindTitles[kind]}, {budgetTexts.dashPlan}
                </th>,
              ])}
            </tr>
          </thead>
          <tbody>
            {months.map((row) => (
              <tr key={row.month}>
                <th scope="row">{monthLabel(row.month)}</th>
                {KINDS.flatMap((kind) => [
                  <td key={kind}>{formatMoney(row.tracked[kind], BASE_CURRENCY)}</td>,
                  <td key={`${kind}-plan`}>{formatMoney(row.budget[kind], BASE_CURRENCY)}</td>,
                ])}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
