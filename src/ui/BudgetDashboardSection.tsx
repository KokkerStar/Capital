import { lazy, Suspense, useMemo, useState, type JSX } from 'react';
import {
  useBudgetCategories,
  useBudgetSettings,
  usePlanEntries,
  useToday,
  useTransactions,
} from '../app';
import {
  BASE_CURRENCY,
  formatMoney,
  formatShareBp,
  type BudgetKind,
  type BudgetPeriod,
} from '../domain';
import {
  buildBudgetDashboard,
  sliceFill,
  type DashboardSection,
  type DashboardSlice,
} from './budgetDashboardData';
import { budgetTexts, daysText, tableRegionLabel } from './texts';

const BudgetDonutChart = lazy(() => import('./BudgetDonutChart'));

function money(amountMinor: number): string {
  return formatMoney(amountMinor, BASE_CURRENCY);
}

function bp(value: number | null): string {
  return value === null ? budgetTexts.dashNoValue : formatShareBp(value);
}

function negative(amountMinor: number, base = ''): string | undefined {
  const cls = amountMinor < 0 ? `${base} amount-negative` : base;
  return cls.trim() || undefined;
}

function SectionTable({ section }: { section: DashboardSection }): JSX.Element {
  const title = budgetTexts.kindTitles[section.kind];
  return (
    <div
      className="plan-table-wrapper"
      role="region"
      aria-label={tableRegionLabel(title)}
      tabIndex={0}
    >
      <table className="plan-table dashboard-table">
        <caption>
          <span className="table-pinned">{title}</span>
        </caption>
        <thead>
          <tr>
            <th scope="col" className="plan-sticky">
              {budgetTexts.dashColCategory}
            </th>
            <th scope="col">{budgetTexts.dashColTracked}</th>
            <th scope="col">{budgetTexts.dashColBudget}</th>
            <th scope="col">{budgetTexts.dashColCompl}</th>
            <th scope="col">{budgetTexts.dashColRemaining}</th>
            <th scope="col">{budgetTexts.dashColExcess}</th>
          </tr>
        </thead>
        <tbody>
          {section.rows.length === 0 ? (
            <tr>
              <td colSpan={6}>
                <span className="empty-hint table-pinned">{budgetTexts.dashEmptySection}</span>
              </td>
            </tr>
          ) : (
            section.rows.map((row) => (
              <tr key={row.categoryId} className={row.archived ? 'plan-row-archived' : undefined}>
                <th scope="row" className="plan-sticky">
                  {row.name}
                  {row.archived ? ` ${budgetTexts.planArchivedSuffix}` : ''}
                </th>
                <td className="plan-amount">{money(row.trackedMinor)}</td>
                <td className="plan-amount">{money(row.budgetMinor)}</td>
                <td className="plan-amount">{bp(row.complBp)}</td>
                <td className="plan-amount">{money(row.remainingMinor)}</td>
                <td className={negative(row.excessMinor > 0 ? -1 : 0, 'plan-amount')}>
                  {money(row.excessMinor)}
                </td>
              </tr>
            ))
          )}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" className="plan-sticky">
              {budgetTexts.dashTotal}
            </th>
            <td className="plan-amount">{money(section.trackedMinor)}</td>
            <td className="plan-amount">{money(section.budgetMinor)}</td>
            <td className="plan-amount">{bp(section.complBp)}</td>
            <td className="plan-amount">{money(section.remainingMinor)}</td>
            <td className={negative(section.excessMinor > 0 ? -1 : 0, 'plan-amount')}>
              {money(section.excessMinor)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function ChartCard({
  kind,
  slices,
}: {
  kind: BudgetKind;
  slices: readonly DashboardSlice[];
}): JSX.Element {
  const title = budgetTexts.kindTitles[kind];
  return (
    <figure className="dashboard-chart">
      <figcaption>{title}</figcaption>
      <Suspense fallback={<div className="budget-donut" aria-hidden="true" />}>
        <BudgetDonutChart slices={slices} />
      </Suspense>
      <ul className="dashboard-legend" aria-label={title}>
        {slices.map((slice) => (
          <li key={slice.id}>
            <span
              className="color-dot"
              style={{ backgroundColor: sliceFill(slice.color) }}
              aria-hidden="true"
            />
            <span className="dashboard-legend-name">{slice.label}</span>
            <span className="dashboard-legend-value">
              {money(slice.amountMinor)} · {formatShareBp(slice.shareBp)}
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

export function BudgetDashboardSection(): JSX.Element {
  const today = useToday();
  const [year, setYear] = useState(() => Number(today.slice(0, 4)));
  const [month, setMonth] = useState(() => today.slice(5, 7));
  const categories = useBudgetCategories({ includeArchived: true });
  const planEntries = usePlanEntries(year);
  const transactions = useTransactions();
  const settings = useBudgetSettings();

  const period: BudgetPeriod = useMemo(
    () =>
      month === ''
        ? { kind: 'year', year }
        : { kind: 'month', month: `${String(year).padStart(4, '0')}-${month}` },
    [year, month],
  );

  const view = useMemo(
    () =>
      categories && planEntries && transactions && settings
        ? buildBudgetDashboard({ categories, planEntries, transactions, period, settings, today })
        : undefined,
    [categories, planEntries, transactions, settings, period, today],
  );

  if (!categories || !view || !settings) {
    return <p className="empty-hint">{budgetTexts.loading}</p>;
  }
  if (categories.length === 0) {
    return <p className="empty-hint">{budgetTexts.dashNoCategories}</p>;
  }

  const [income, expense, savings] = view.sections as [
    DashboardSection,
    DashboardSection,
    DashboardSection,
  ];
  const kpis: { label: string; value: string; note?: string; negative?: boolean }[] = [
    {
      label: budgetTexts.kindTitles.income,
      value: money(income.trackedMinor),
      note: `${budgetTexts.dashOfPlan} ${money(income.budgetMinor)}`,
    },
    {
      label: budgetTexts.kindTitles.expense,
      value: money(expense.trackedMinor),
      note: `${budgetTexts.dashOfPlan} ${money(expense.budgetMinor)}`,
    },
    {
      label: budgetTexts.kindTitles.savings,
      value: money(savings.trackedMinor),
      note: `${budgetTexts.dashOfPlan} ${money(savings.budgetMinor)}`,
    },
    {
      label: budgetTexts.dashBalance,
      value: money(view.totals.balanceMinor),
      negative: view.totals.balanceMinor < 0,
    },
    {
      label: budgetTexts.dashSavingsRate,
      value: bp(view.savingsRateBp),
      note:
        settings.savingsRateMode === 'allocated'
          ? budgetTexts.savingsRateAllocated
          : budgetTexts.savingsRateNotSpent,
      negative: view.savingsRateBp !== null && view.savingsRateBp < 0,
    },
    { label: budgetTexts.dashDays, value: daysText(view.days.elapsed, view.days.total) },
  ];
  const charts = view.charts.filter((chart) => chart.slices.length > 0);

  return (
    <div className="budget-dashboard">
      <div className="dashboard-period">
        <div className="plan-year-bar">
          <button
            type="button"
            className="btn btn-secondary"
            aria-label={budgetTexts.previousYear}
            onClick={() => setYear((y) => y - 1)}
          >
            ‹
          </button>
          <span className="plan-year" aria-live="polite" aria-label={budgetTexts.dashYearLabel}>
            {year}
          </span>
          <button
            type="button"
            className="btn btn-secondary"
            aria-label={budgetTexts.nextYear}
            onClick={() => setYear((y) => y + 1)}
          >
            ›
          </button>
        </div>
        <div className="field">
          <label htmlFor="dash-period">{budgetTexts.dashPeriodLabel}</label>
          <select id="dash-period" value={month} onChange={(e) => setMonth(e.target.value)}>
            <option value="">{budgetTexts.dashWholeYear}</option>
            {budgetTexts.monthLong.map((name, index) => (
              <option key={name} value={String(index + 1).padStart(2, '0')}>
                {name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <dl className="transaction-summary dashboard-kpis" aria-label={budgetTexts.dashKpiLabel}>
        {kpis.map((kpi) => (
          <div key={kpi.label} className="transaction-summary-item dashboard-kpi">
            <dt>{kpi.label}</dt>
            <dd className={kpi.negative ? 'amount-negative' : undefined}>{kpi.value}</dd>
            {kpi.note ? <dd className="dashboard-kpi-note">{kpi.note}</dd> : null}
          </div>
        ))}
      </dl>

      {view.sections.map((section) => (
        <SectionTable key={section.kind} section={section} />
      ))}

      {charts.length > 0 ? (
        <section className="dashboard-charts" aria-labelledby="dash-charts-title">
          <h3 id="dash-charts-title">{budgetTexts.dashChartsTitle}</h3>
          <div className="dashboard-chart-grid">
            {charts.map((chart) => (
              <ChartCard key={chart.kind} kind={chart.kind} slices={chart.slices} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
