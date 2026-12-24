import { useId, useState, type JSX } from 'react';
import { useCapitalService, usePlanEntries, useToday } from '../app';
import {
  BASE_CURRENCY,
  categoryKeyId,
  formatMoney,
  periodMonths,
  type BudgetCategory,
  type PlanSheet,
} from '../domain';
import { buildPlanImportPreview, groupPlanPreview } from './budgetImportData';
import { downloadJsonFile } from './download';
import {
  budgetTexts,
  importMoreIssuesText,
  importTexts,
  planImportButton,
  planImportIssueText,
  planImportReplaceText,
  planImportSuccessText,
  planImportTexts,
  tableRegionLabel,
} from './texts';

const MAX_DISPLAYED_ISSUES = 50;

function AmountCell({
  amountMinor,
  total = false,
}: {
  amountMinor: number;
  total?: boolean;
}): JSX.Element {
  const zero = amountMinor === 0 ? ' plan-amount-zero' : '';
  return (
    <td className={`plan-amount${zero}${total ? ' plan-total' : ''}`}>
      {formatMoney(amountMinor, BASE_CURRENCY)}
    </td>
  );
}

/** Podgląd i zapis planu rocznego z arkusza albo ze schowka (T27, T28, D30, D31). */
export function BudgetPlanImport({
  parse,
  categories,
  onImported,
}: {
  /** Odczyt planu; rok dotyczy tabel, które go nie podają. */
  parse: (year: number) => PlanSheet | null;
  categories: readonly BudgetCategory[];
  onImported: (message: string) => void;
}): JSX.Element | null {
  const service = useCapitalService();
  const currentYear = Number(useToday().slice(0, 4));
  const [pickedYear, setPickedYear] = useState<number | null>(null);
  const [skipEmpty, setSkipEmpty] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [failed, setFailed] = useState(false);

  const id = useId();
  const defaultPlan = parse(currentYear);
  const yearOptions = defaultPlan?.yearAssumed
    ? [currentYear - 1, currentYear, currentYear + 1]
    : (defaultPlan?.years ?? []);
  const year =
    pickedYear !== null && yearOptions.includes(pickedYear)
      ? pickedYear
      : yearOptions.includes(currentYear)
        ? currentYear
        : (yearOptions[0] ?? currentYear);
  const plan = parse(year);
  const entries = usePlanEntries(year);
  if (!plan) {
    return null;
  }

  const preview = buildPlanImportPreview(plan, year, categories, entries ?? [], skipEmpty);
  const months = periodMonths({ kind: 'year', year });
  const groups = groupPlanPreview(preview.rows, months);

  async function handleCommit(): Promise<void> {
    setCommitting(true);
    setFailed(false);
    try {
      const backup = await service.exportBackup();
      downloadJsonFile(backup.fileName, backup.json);
      const result = await service.commitPlanImport({
        year,
        categories: preview.rows.map((row) => row.category),
      });
      if (result.ok) {
        onImported(
          planImportSuccessText(
            year,
            result.value.entries,
            result.value.categories,
            backup.fileName,
          ),
        );
      } else {
        setFailed(true);
      }
    } catch {
      setFailed(true);
    } finally {
      setCommitting(false);
    }
  }

  return (
    <section className="import-card" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>{planImportTexts.title}</h3>
      <div className="field">
        <label htmlFor={`${id}-year`}>{planImportTexts.yearLabel}</label>
        <select
          id={`${id}-year`}
          value={year}
          onChange={(event) => setPickedYear(Number(event.target.value))}
        >
          {yearOptions.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </div>
      {plan.yearAssumed ? <p className="empty-hint">{planImportTexts.yearAssumed}</p> : null}

      <div
        className="plan-table-wrapper plan-import-preview"
        role="region"
        aria-label={tableRegionLabel(planImportTexts.tableLabel)}
        tabIndex={0}
      >
        <table className="plan-table" aria-label={planImportTexts.tableLabel}>
          {groups.map((group) => (
            <tbody key={group.kind} aria-label={budgetTexts.kindTitles[group.kind]}>
              <tr className="plan-group-header">
                <th scope="rowgroup" className="plan-sticky">
                  {budgetTexts.kindTitles[group.kind]}
                </th>
                <th scope="col">{planImportTexts.totalHeader}</th>
                {budgetTexts.monthShort.map((name) => (
                  <th key={name} scope="col">
                    {name}
                  </th>
                ))}
              </tr>
              {group.rows.map((row) => (
                <tr key={categoryKeyId(row.category)}>
                  <th scope="row" className="plan-sticky">
                    {row.category.name}
                    <span className="plan-import-status">
                      {row.isNew ? planImportTexts.statusNew : planImportTexts.statusExisting}
                    </span>
                  </th>
                  <AmountCell amountMinor={row.totalMinor} total />
                  {months.map((month) => (
                    <AmountCell key={month} amountMinor={row.category.amounts.get(month) ?? 0} />
                  ))}
                </tr>
              ))}
              <tr className="plan-group-total">
                <th scope="row" className="plan-sticky">
                  {budgetTexts.planSectionTotal}
                </th>
                <AmountCell amountMinor={group.totalMinor} total />
                {group.monthTotals.map((total, index) => (
                  <AmountCell key={months[index]} amountMinor={total} />
                ))}
              </tr>
            </tbody>
          ))}
        </table>
      </div>

      <div className="field field-checkbox">
        <input
          id={`${id}-skip`}
          type="checkbox"
          checked={skipEmpty}
          onChange={(event) => setSkipEmpty(event.target.checked)}
        />
        <label htmlFor={`${id}-skip`}>{planImportTexts.skipEmpty}</label>
      </div>

      {preview.issues.length > 0 ? (
        <div>
          <p>{planImportTexts.issuesNote}</p>
          <ul className="import-issues">
            {preview.issues.slice(0, MAX_DISPLAYED_ISSUES).map((issue) => (
              <li key={`${issue.row}-${issue.month ?? issue.code}`}>
                {planImportIssueText(issue)}
              </li>
            ))}
          </ul>
          {preview.issues.length > MAX_DISPLAYED_ISSUES ? (
            <p className="empty-hint">
              {importMoreIssuesText(preview.issues.length - MAX_DISPLAYED_ISSUES)}
            </p>
          ) : null}
        </div>
      ) : null}

      {preview.replaced > 0 ? <p role="status">{planImportReplaceText(preview.replaced)}</p> : null}
      <p className="empty-hint">
        {planImportTexts.keepNote} {planImportTexts.undoNote}
      </p>
      {failed ? (
        <p className="form-alert" role="alert">
          {importTexts.commitError}
        </p>
      ) : null}
      <div className="form-actions import-actions">
        <button
          type="button"
          className="btn btn-primary"
          disabled={!preview.hasChanges || committing || entries === undefined}
          onClick={() => {
            void handleCommit();
          }}
        >
          {planImportButton(preview.entryCount, year)}
        </button>
        {!preview.hasChanges ? <span className="empty-hint">{planImportTexts.nothing}</span> : null}
      </div>
    </section>
  );
}
