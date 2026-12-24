import { useMemo, useState, type JSX } from 'react';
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
import { BudgetCapitalCard } from './BudgetCapitalCard';
import { BudgetCategoriesCard } from './BudgetCategoriesCard';
import { BudgetMonthsCard } from './BudgetMonthsCard';
import { buildBudgetDashboard, type DashboardSection } from './budgetDashboardData';
import { budgetTexts, periodNoteText, tableRegionLabel } from './texts';

function money(amountMinor: number): string {
  return formatMoney(amountMinor, BASE_CURRENCY);
}

interface PerformanceValues {
  trackedMinor: number;
  budgetMinor: number;
  complBp: number | null;
  toPlanMinor: number;
}

function PerformanceRow({
  name,
  kind,
  values,
  archived = false,
}: {
  name: string;
  kind: BudgetKind;
  values: PerformanceValues;
  archived?: boolean;
}): JSX.Element {
  // Ponad plan jest złą wiadomością tylko przy wydatkach (D32).
  const overspent = kind === 'expense' && values.toPlanMinor < 0;
  return (
    <tr className={archived ? 'plan-row-archived' : undefined}>
      <th scope="row">
        {name}{' '}
        <small>
          {values.complBp === null
            ? budgetTexts.dashNoPlan
            : `${formatShareBp(values.complBp)} ${budgetTexts.dashOfPlanSuffix}`}
        </small>
      </th>
      <td>
        {money(values.trackedMinor)}
        {values.budgetMinor !== 0 ? (
          <>
            {' '}
            <small>
              {budgetTexts.dashOfAmount} {money(values.budgetMinor)}
            </small>
          </>
        ) : null}
      </td>
      <td className={overspent ? 'amount-negative' : undefined}>{money(values.toPlanMinor)}</td>
    </tr>
  );
}

function SectionTable({ section }: { section: DashboardSection }): JSX.Element {
  const title = budgetTexts.kindTitles[section.kind];
  return (
    <div
      className="dashboard-card performance-wrapper"
      role="region"
      aria-label={tableRegionLabel(title)}
      tabIndex={0}
    >
      <table className="performance-table">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">{budgetTexts.dashColCategory}</th>
            <th scope="col">{budgetTexts.dashColTracked}</th>
            <th scope="col">{budgetTexts.dashColToPlan}</th>
          </tr>
        </thead>
        <tbody>
          {section.rows.length === 0 ? (
            <tr>
              <td colSpan={3} className="performance-empty">
                {budgetTexts.dashEmptySection}
              </td>
            </tr>
          ) : (
            section.rows.map((row) => (
              <PerformanceRow
                key={row.categoryId}
                name={row.archived ? `${row.name} ${budgetTexts.planArchivedSuffix}` : row.name}
                kind={section.kind}
                values={row}
                archived={row.archived}
              />
            ))
          )}
        </tbody>
        {section.rows.length > 0 ? (
          <tfoot>
            <PerformanceRow name={budgetTexts.dashTotal} kind={section.kind} values={section} />
          </tfoot>
        ) : null}
      </table>
    </div>
  );
}

export function BudgetDashboardSection({
  onGoToClasses,
}: {
  onGoToClasses: () => void;
}): JSX.Element {
  const today = useToday();
  const settings = useBudgetSettings();
  // `month` pusty = cały rok
  const [selected, setSelected] = useState(() => ({
    year: Number(today.slice(0, 4)),
    month: today.slice(5, 7),
  }));
  const startYear = settings?.budgetStartYear;
  const { year, month } =
    startYear !== undefined && selected.year < startYear
      ? { year: startYear, month: selected.month === '' ? '' : '01' }
      : selected;
  const categories = useBudgetCategories({ includeArchived: true });
  const planEntries = usePlanEntries(year);
  const transactions = useTransactions();

  const period: BudgetPeriod = useMemo(
    () =>
      month === ''
        ? { kind: 'year', year }
        : { kind: 'month', month: `${String(year).padStart(4, '0')}-${month}` },
    [year, month],
  );

  const currentView = useMemo(
    () =>
      categories && planEntries && transactions && settings
        ? buildBudgetDashboard({ categories, planEntries, transactions, period, settings, today })
        : undefined,
    [categories, planEntries, transactions, settings, period, today],
  );

  // Podczas wczytywania planu innego roku zostaje poprzedni widok, żeby ekran nie migał.
  const [view, setView] = useState(currentView);
  if (currentView !== undefined && currentView !== view) {
    setView(currentView);
  }

  if (!categories || !view) {
    return <p className="empty-hint">{budgetTexts.loading}</p>;
  }
  if (categories.length === 0) {
    return (
      <div className="budget-dashboard">
        <p className="empty-hint">{budgetTexts.dashNoCategories}</p>
        <BudgetCapitalCard onGoToClasses={onGoToClasses} />
      </div>
    );
  }

  const savingsRate =
    view.savingsRateBp === null ? budgetTexts.dashNoValue : formatShareBp(view.savingsRateBp);

  return (
    <div className="budget-dashboard">
      <div className="dashboard-period">
        <div className="plan-year-bar">
          <button
            type="button"
            className="btn btn-secondary"
            aria-label={budgetTexts.previousYear}
            disabled={startYear === undefined || year <= startYear}
            onClick={() => setSelected({ year: year - 1, month })}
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
            onClick={() => setSelected({ year: year + 1, month })}
          >
            ›
          </button>
        </div>
        <div className="field">
          <label htmlFor="dash-period">{budgetTexts.dashPeriodLabel}</label>
          <select
            id="dash-period"
            value={month}
            onChange={(e) => setSelected({ year, month: e.target.value })}
          >
            <option value="">{budgetTexts.dashWholeYear}</option>
            {budgetTexts.monthLong.map((name, index) => (
              <option key={name} value={String(index + 1).padStart(2, '0')}>
                {name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <dl className="dashboard-card dashboard-summary" aria-label={budgetTexts.dashKpiLabel}>
        <div className="dashboard-balance">
          <dt>{budgetTexts.dashBalance}</dt>
          <dd
            className={`dashboard-balance-value${view.totals.balanceMinor < 0 ? ' amount-negative' : ''}`}
          >
            {money(view.totals.balanceMinor)}
          </dd>
          <dd className="dashboard-note">
            {periodNoteText(savingsRate, view.days.elapsed, view.days.total)}
          </dd>
        </div>
        {view.sections.map((section) => (
          <div key={section.kind} className="dashboard-kind">
            <dt>{budgetTexts.kindTitles[section.kind]}</dt>
            <dd>{money(section.trackedMinor)}</dd>
            <dd className="dashboard-note">
              {budgetTexts.dashOfPlan} {money(section.budgetMinor)}
            </dd>
          </div>
        ))}
      </dl>

      <BudgetCapitalCard onGoToClasses={onGoToClasses} />
      <BudgetMonthsCard year={view.year} months={view.months} />
      <BudgetCategoriesCard sections={view.sections} slicesBy={view.slicesBy} />

      {view.sections.map((section) => (
        <SectionTable key={section.kind} section={section} />
      ))}
    </div>
  );
}
