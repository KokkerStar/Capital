import { useId, useLayoutEffect, useRef, useState, type JSX } from 'react';
import { useBudgetCategories, useCapitalService, usePlanEntries, useToday } from '../app';
import { BASE_CURRENCY, formatMoney, monthOf, type IsoMonth, type PlanTotals } from '../domain';
import { buildPlanGrid, type PlanGrid, type PlanGridSection } from './budgetPlanData';
import { PlanCell } from './PlanCell';
import { budgetTexts, planCellLabel, planTitle, tableRegionLabel } from './texts';

function money(amountMinor: number): string {
  return formatMoney(amountMinor, BASE_CURRENCY);
}

function amountClass(amountMinor: number): string {
  return amountMinor < 0 ? 'plan-amount amount-negative' : 'plan-amount';
}

function TotalsCells({ totals }: { totals: PlanTotals }): JSX.Element {
  return (
    <>
      {totals.months.map((amount, index) => (
        <td key={index} className={amountClass(amount)}>
          {money(amount)}
        </td>
      ))}
      <td className={`${amountClass(totals.total)} plan-total`}>{money(totals.total)}</td>
    </>
  );
}

function SectionRows({
  section,
  year,
  months,
}: {
  section: PlanGridSection;
  year: number;
  months: IsoMonth[];
}): JSX.Element {
  const service = useCapitalService();
  const headingId = useId();

  return (
    <tbody aria-labelledby={headingId}>
      <tr className="plan-group-header">
        <th id={headingId} scope="rowgroup" className="plan-sticky">
          {budgetTexts.kindTitles[section.kind]}
        </th>
        {budgetTexts.monthShort.map((m, index) => (
          <th key={m} scope="col" data-month={months[index]}>
            {m}
          </th>
        ))}
        <th scope="col">{budgetTexts.planTotalHeader}</th>
      </tr>
      {section.rows.length === 0 ? (
        <tr>
          <td colSpan={14}>
            <span className="empty-hint table-pinned">{budgetTexts.emptyKind}</span>
          </td>
        </tr>
      ) : (
        section.rows.map((row) => (
          <tr key={row.category.id} className={row.readOnly ? 'plan-row-archived' : undefined}>
            <th scope="row" className="plan-sticky">
              {row.category.name}
              {row.readOnly ? ` ${budgetTexts.planArchivedSuffix}` : ''}
            </th>
            {row.months.map((amount, index) => (
              <td key={months[index]}>
                <PlanCell
                  label={planCellLabel(row.category.name, index, year)}
                  amountMinor={amount}
                  readOnly={row.readOnly}
                  onSave={async (value) => {
                    const result = await service.setPlanAmount(
                      row.category.id,
                      months[index]!,
                      value,
                    );
                    return result.ok;
                  }}
                />
              </td>
            ))}
            <td className={`${amountClass(row.total)} plan-total`}>{money(row.total)}</td>
          </tr>
        ))
      )}
      <tr className="plan-group-total">
        <th scope="row" className="plan-sticky">
          {budgetTexts.planSectionTotal}
        </th>
        <TotalsCells totals={section.totals} />
      </tr>
    </tbody>
  );
}

/** Jedna tabela na rok, żeby miesiące wszystkich grup były w jednej osi (D27). */
function PlanTable({
  grid,
  currentMonth,
}: {
  grid: PlanGrid;
  currentMonth: IsoMonth;
}): JSX.Element {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const allocatedId = useId();
  const title = planTitle(grid.year);

  // Tylko przy wejściu: komponent ma `key` z rokiem, a zapis komórki nie rusza przewijania.
  useLayoutEffect(() => {
    const wrapper = wrapperRef.current;
    const column = wrapper?.querySelector(`[data-month="${currentMonth}"]`);
    const names = wrapper?.querySelector('.plan-sticky');
    if (wrapper && column && names) {
      wrapper.scrollLeft +=
        column.getBoundingClientRect().left - names.getBoundingClientRect().right;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={wrapperRef}
      className="plan-table-wrapper"
      role="region"
      aria-label={tableRegionLabel(title)}
      tabIndex={0}
    >
      <table className="plan-table">
        <caption className="sr-only">{title}</caption>
        {grid.sections.map((section) => (
          <SectionRows key={section.kind} section={section} year={grid.year} months={grid.months} />
        ))}
        <tbody aria-labelledby={allocatedId}>
          <tr className="plan-group-total plan-allocated">
            <th id={allocatedId} scope="row" className="plan-sticky">
              {budgetTexts.planToBeAllocated}
            </th>
            <TotalsCells totals={grid.toBeAllocated} />
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function BudgetPlanSection(): JSX.Element {
  const today = useToday();
  const [year, setYear] = useState(() => Number(today.slice(0, 4)));
  const categories = useBudgetCategories({ includeArchived: true });
  const entries = usePlanEntries(year);

  const yearBar = (
    <div className="plan-year-bar">
      <button
        type="button"
        className="btn btn-secondary"
        aria-label={budgetTexts.previousYear}
        onClick={() => setYear((y) => y - 1)}
      >
        ‹
      </button>
      <span className="plan-year" aria-live="polite" aria-label={budgetTexts.planYearLabel}>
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
  );

  if (categories === undefined || entries === undefined) {
    return (
      <div className="budget-plan">
        {yearBar}
        <p className="status-message" role="status">
          {budgetTexts.loading}
        </p>
      </div>
    );
  }

  if (categories.length === 0) {
    return (
      <div className="budget-plan">
        <p className="empty-hint">{budgetTexts.planEmpty}</p>
      </div>
    );
  }

  const grid = buildPlanGrid(categories, entries, year);

  return (
    <div className="budget-plan">
      {yearBar}
      <PlanTable key={grid.year} grid={grid} currentMonth={monthOf(today)} />
    </div>
  );
}
