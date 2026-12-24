import { lazy, Suspense, useId, useState, type JSX } from 'react';
import { BASE_CURRENCY, formatMoney, type BudgetKind } from '../domain';
import type { BudgetDashboard, DashboardSection } from './budgetDashboardData';
import { Segmented } from './Segmented';
import { budgetTexts } from './texts';

const BudgetDonutChart = lazy(() => import('./BudgetDonutChart'));

/** Podział wykonania (albo planu, D38) na kategorie w okresie; na telefonie jeden rodzaj naraz (D36). */
export function BudgetCategoriesCard({
  sections,
  slicesBy,
  title = budgetTexts.dashCategoriesTitle,
}: {
  sections: readonly DashboardSection[];
  slicesBy: BudgetDashboard['slicesBy'];
  title?: string;
}): JSX.Element | null {
  const titleId = useId();
  const isPlan = slicesBy === 'budget';
  const [selected, setSelected] = useState<BudgetKind>('expense');

  if (sections.every((section) => section.slices.length === 0)) {
    return null;
  }

  return (
    <section className="dashboard-card" aria-labelledby={titleId}>
      <h3 id={titleId}>{title}</h3>
      {isPlan ? <p className="dashboard-note">{budgetTexts.dashCategoriesPlanNote}</p> : null}
      <div className="category-charts-switch">
        <Segmented
          label={budgetTexts.dashCategoriesSwitch}
          options={sections.map(({ kind }) => ({
            value: kind,
            label: budgetTexts.kindTitles[kind],
          }))}
          value={selected}
          onChange={setSelected}
        />
      </div>
      <div className="category-charts">
        {sections.map(({ kind, slices, trackedMinor, budgetMinor }) => (
          <div
            key={kind}
            className="category-chart"
            data-selected={kind === selected ? '' : undefined}
          >
            <h4>
              {budgetTexts.kindTitles[kind]}
              {isPlan ? ` · ${budgetTexts.dashPlan}` : null}
            </h4>
            {slices.length === 0 ? (
              <p className="dashboard-note">{budgetTexts.dashEmptySection}</p>
            ) : (
              <>
                <p className="category-chart-total">
                  {formatMoney(isPlan ? budgetMinor : trackedMinor, BASE_CURRENCY)}
                </p>
                <div className="category-chart-plot" aria-hidden="true" data-testid="budget-donut">
                  <Suspense fallback={null}>
                    <BudgetDonutChart slices={slices} />
                  </Suspense>
                </div>
                <ul className="category-legend" aria-label={budgetTexts.kindTitles[kind]}>
                  {slices.map((slice) => (
                    <li key={slice.id}>
                      <span
                        className="color-dot"
                        style={{ backgroundColor: slice.color }}
                        aria-hidden="true"
                      />
                      <span className="category-legend-name">{slice.label}</span>
                      <span>{formatMoney(slice.amountMinor, BASE_CURRENCY)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
