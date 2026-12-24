import { useId, useLayoutEffect, useRef, useState, type JSX } from 'react';
import {
  useBudgetCategories,
  useBudgetSettings,
  useCapitalService,
  usePlanEntries,
  useToday,
  useTransactions,
} from '../app';
import {
  addMonths,
  BASE_CURRENCY,
  buildActualPlanSource,
  clampToStartYear,
  firstBudgetMonth,
  formatMoney,
  monthOf,
  type IsoMonth,
  type PlanTotals,
} from '../domain';
import { buildPlanGrid, type PlanGrid, type PlanGridSection } from './budgetPlanData';
import { BudgetPlanProposal } from './BudgetPlanProposal';
import { PlanCell } from './PlanCell';
import { Segmented } from './Segmented';
import {
  budgetTexts,
  monthLabel,
  planCellLabel,
  planMonthTitle,
  planProposalOpenButton,
  planProposalSavedText,
  planTitle,
  tableRegionLabel,
} from './texts';

function money(amountMinor: number): string {
  return formatMoney(amountMinor, BASE_CURRENCY);
}

function amountClass(amountMinor: number): string {
  return amountMinor < 0 ? 'plan-amount amount-negative' : 'plan-amount';
}

type PlanRange = 'month' | 'year';

/** Które kolumny pokazać: jeden miesiąc albo cały rok z sumą. */
interface PlanColumns {
  monthIndexes: readonly number[];
  withTotal: boolean;
}

const YEAR_COLUMNS: PlanColumns = {
  monthIndexes: budgetTexts.monthShort.map((_, index) => index),
  withTotal: true,
};

function TotalsCells({
  totals,
  columns,
}: {
  totals: PlanTotals;
  columns: PlanColumns;
}): JSX.Element {
  return (
    <>
      {columns.monthIndexes.map((index) => (
        <td key={index} className={amountClass(totals.months[index]!)}>
          {money(totals.months[index]!)}
        </td>
      ))}
      {columns.withTotal ? (
        <td className={`${amountClass(totals.total)} plan-total`}>{money(totals.total)}</td>
      ) : null}
    </>
  );
}

function SectionRows({
  section,
  year,
  months,
  columns,
  editing,
}: {
  section: PlanGridSection;
  year: number;
  months: IsoMonth[];
  columns: PlanColumns;
  editing: boolean;
}): JSX.Element {
  const service = useCapitalService();
  const headingId = useId();

  // W widoku miesiąca kategoria z archiwum liczy się tylko, gdy ma w nim wpis.
  const rows = section.rows.filter(
    (row) => !row.readOnly || columns.monthIndexes.some((index) => row.months[index] !== 0),
  );

  return (
    <tbody aria-labelledby={headingId}>
      <tr className="plan-group-header">
        <th id={headingId} scope="rowgroup" className="plan-sticky">
          {budgetTexts.kindTitles[section.kind]}
        </th>
        {columns.monthIndexes.map((index) => (
          <th key={index} scope="col" data-month={months[index]}>
            {budgetTexts.monthShort[index]}
          </th>
        ))}
        {columns.withTotal ? <th scope="col">{budgetTexts.planTotalHeader}</th> : null}
      </tr>
      {rows.length === 0 ? (
        <tr>
          <td colSpan={1 + columns.monthIndexes.length + (columns.withTotal ? 1 : 0)}>
            <span className="empty-hint table-pinned">{budgetTexts.emptyKind}</span>
          </td>
        </tr>
      ) : (
        rows.map((row) => (
          <tr key={row.category.id} className={row.readOnly ? 'plan-row-archived' : undefined}>
            <th scope="row" className="plan-sticky">
              {row.category.name}
              {row.readOnly ? ` ${budgetTexts.planArchivedSuffix}` : ''}
            </th>
            {columns.monthIndexes.map((index) => {
              const amount = row.months[index]!;
              return editing ? (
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
              ) : (
                <td
                  key={months[index]}
                  className={amount === 0 ? 'plan-amount plan-amount-zero' : 'plan-amount'}
                >
                  {money(amount)}
                </td>
              );
            })}
            {columns.withTotal ? (
              <td className={`${amountClass(row.total)} plan-total`}>{money(row.total)}</td>
            ) : null}
          </tr>
        ))
      )}
      <tr className="plan-group-total">
        <th scope="row" className="plan-sticky">
          {budgetTexts.planSectionTotal}
        </th>
        <TotalsCells totals={section.totals} columns={columns} />
      </tr>
    </tbody>
  );
}

/** Jedna tabela dla wszystkich grup, żeby kwoty były w jednej osi (D27, D29). */
function PlanTable({
  grid,
  range,
  month,
  editing,
}: {
  grid: PlanGrid;
  range: PlanRange;
  month: IsoMonth;
  editing: boolean;
}): JSX.Element {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const allocatedId = useId();
  const title = range === 'year' ? planTitle(grid.year) : planMonthTitle(month);
  const columns: PlanColumns =
    range === 'year'
      ? YEAR_COLUMNS
      : { monthIndexes: [grid.months.indexOf(month)], withTotal: false };

  // Tylko przy wejściu: komponent ma `key` z zakresem, a zapis komórki nie rusza przewijania.
  useLayoutEffect(() => {
    const wrapper = wrapperRef.current;
    const column = wrapper?.querySelector(`[data-month="${month}"]`);
    const names = wrapper?.querySelector('.plan-sticky');
    if (range === 'year' && wrapper && column && names) {
      wrapper.scrollLeft +=
        column.getBoundingClientRect().left - names.getBoundingClientRect().right;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={wrapperRef}
      className={`plan-table-wrapper${range === 'month' ? ' plan-month' : ''}`}
      role="region"
      aria-label={tableRegionLabel(title)}
      tabIndex={0}
    >
      <table className="plan-table">
        <caption className="sr-only">{title}</caption>
        {grid.sections.map((section) => (
          <SectionRows
            key={section.kind}
            section={section}
            year={grid.year}
            months={grid.months}
            columns={columns}
            editing={editing}
          />
        ))}
        <tbody aria-labelledby={allocatedId}>
          <tr className="plan-group-total plan-allocated">
            <th id={allocatedId} scope="row" className="plan-sticky">
              {budgetTexts.planToBeAllocated}
            </th>
            <TotalsCells totals={grid.toBeAllocated} columns={columns} />
          </tr>
        </tbody>
      </table>
    </div>
  );
}

const RANGE_OPTIONS = [
  { value: 'month', label: budgetTexts.planRangeMonth },
  { value: 'year', label: budgetTexts.planRangeYear },
] as const;

const MODE_OPTIONS = [
  { value: 'view', label: budgetTexts.planModeView },
  { value: 'edit', label: budgetTexts.planModeEdit },
] as const;

export function BudgetPlanSection(): JSX.Element {
  const today = useToday();
  const [range, setRange] = useState<PlanRange>('month');
  const [mode, setMode] = useState<'view' | 'edit'>('view');
  // Jeden stan dla obu zakresów: rok przesuwa się o 12 miesięcy.
  const [selectedMonth, setMonth] = useState<IsoMonth>(() => monthOf(today));
  const [proposing, setProposing] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const returnFocusRef = useRef(false);
  const settings = useBudgetSettings();
  const month = settings
    ? clampToStartYear(selectedMonth, settings.budgetStartYear)
    : selectedMonth;
  const year = Number(month.slice(0, 4));
  const categories = useBudgetCategories({ includeArchived: true });
  const entries = usePlanEntries(year);
  const transactions = useTransactions();

  const step = range === 'year' ? 12 : 1;
  const atStart =
    !settings ||
    (range === 'year'
      ? year <= settings.budgetStartYear
      : month <= firstBudgetMonth(settings.budgetStartYear));
  const goTo = (delta: number): void => {
    setSaved(null);
    setMonth(addMonths(month, delta));
  };
  const toolbar = (
    <div className="plan-toolbar">
      <Segmented
        label={budgetTexts.planRangeLabel}
        options={RANGE_OPTIONS}
        value={range}
        onChange={setRange}
      />
      <Segmented
        label={budgetTexts.planModeLabel}
        options={MODE_OPTIONS}
        value={mode}
        onChange={setMode}
      />
      <div className="plan-year-bar">
        <button
          type="button"
          className="btn btn-secondary"
          aria-label={range === 'year' ? budgetTexts.previousYear : budgetTexts.previousMonth}
          disabled={atStart}
          onClick={() => goTo(-step)}
        >
          ‹
        </button>
        <span
          className="plan-year"
          aria-live="polite"
          aria-label={range === 'year' ? budgetTexts.planYearLabel : budgetTexts.planMonthLabel}
        >
          {range === 'year' ? year : monthLabel(month)}
        </span>
        <button
          type="button"
          className="btn btn-secondary"
          aria-label={range === 'year' ? budgetTexts.nextYear : budgetTexts.nextMonth}
          onClick={() => goTo(step)}
        >
          ›
        </button>
      </div>
    </div>
  );

  if (
    categories === undefined ||
    entries === undefined ||
    transactions === undefined ||
    settings === undefined
  ) {
    return (
      <div className="budget-plan">
        {toolbar}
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

  const active = new Set(categories.filter((item) => !item.archived).map((item) => item.id));
  const hasActive = (items: readonly { categoryId: string }[]): boolean =>
    items.some((item) => active.has(item.categoryId));
  const actualSource = buildActualPlanSource({
    year,
    currentMonth: monthOf(today),
    planEntries: entries,
    transactions,
    shift: settings.lateIncomeShift,
  });
  const planSource = hasActive(entries) ? entries : null;
  const actual =
    actualSource.actualMonths.length > 0 && hasActive(actualSource.amounts) ? actualSource : null;

  if (proposing) {
    return (
      <BudgetPlanProposal
        sourceYear={year}
        categories={categories}
        planEntries={planSource}
        actual={actual}
        onCancel={() => {
          returnFocusRef.current = true;
          setProposing(false);
        }}
        onSaved={(count) => {
          setProposing(false);
          setSaved(planProposalSavedText(year + 1, count));
          setRange('year');
          setMonth(firstBudgetMonth(year + 1));
        }}
      />
    );
  }

  return (
    <div className="budget-plan">
      {toolbar}
      {saved ? (
        <p className="import-success" role="status">
          {saved}
        </p>
      ) : null}
      <PlanTable
        key={range === 'year' ? year : range}
        grid={buildPlanGrid(categories, entries, year)}
        range={range}
        month={month}
        editing={mode === 'edit'}
      />
      {planSource || actual ? (
        <button
          type="button"
          className="btn btn-secondary"
          ref={(button) => {
            if (button && returnFocusRef.current) {
              returnFocusRef.current = false;
              button.focus();
            }
          }}
          onClick={() => {
            setSaved(null);
            setProposing(true);
          }}
        >
          {planProposalOpenButton(year + 1)}
        </button>
      ) : null}
    </div>
  );
}
