import { useState, type JSX } from 'react';
import { useBudgetCategories, useCapitalService, usePlanEntries, useToday } from '../app';
import { BASE_CURRENCY, formatMoney, type IsoMonth, type PlanTotals } from '../domain';
import { buildPlanGrid, type PlanGridSection } from './budgetPlanData';
import { PlanCell } from './PlanCell';
import { budgetTexts, planCellLabel } from './texts';

function money(amountMinor: number): string {
  return formatMoney(amountMinor, BASE_CURRENCY);
}

function amountClass(amountMinor: number): string {
  return amountMinor < 0 ? 'plan-amount amount-negative' : 'plan-amount';
}

function MonthHeader({ firstLabel }: { firstLabel: string }): JSX.Element {
  return (
    <thead>
      <tr>
        <th scope="col" className="plan-sticky">
          {firstLabel}
        </th>
        {budgetTexts.monthShort.map((m) => (
          <th key={m} scope="col">
            {m}
          </th>
        ))}
        <th scope="col">{budgetTexts.planTotalHeader}</th>
      </tr>
    </thead>
  );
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

function SectionTable({
  section,
  year,
  months,
}: {
  section: PlanGridSection;
  year: number;
  months: IsoMonth[];
}): JSX.Element {
  const service = useCapitalService();

  return (
    <div className="plan-table-wrapper">
      <table className="plan-table">
        <caption>{budgetTexts.kindTitles[section.kind]}</caption>
        <MonthHeader firstLabel={budgetTexts.planCategoryHeader} />
        <tbody>
          {section.rows.length === 0 ? (
            <tr>
              <td colSpan={14} className="empty-hint">
                {budgetTexts.emptyKind}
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
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" className="plan-sticky">
              {budgetTexts.planSectionTotal}
            </th>
            <TotalsCells totals={section.totals} />
          </tr>
        </tfoot>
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
      {grid.sections.map((section) => (
        <SectionTable key={section.kind} section={section} year={year} months={grid.months} />
      ))}
      <div className="plan-table-wrapper">
        <table className="plan-table plan-table-allocated">
          <caption>{budgetTexts.planToBeAllocated}</caption>
          <MonthHeader firstLabel="" />
          <tbody>
            <tr>
              <th scope="row" className="plan-sticky">
                {budgetTexts.planToBeAllocated}
              </th>
              <TotalsCells totals={grid.toBeAllocated} />
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
