import { useState, type JSX } from 'react';
import { useCapitalService, usePlanEntries, useToday } from '../app';
import {
  BASE_CURRENCY,
  categoryKeyId,
  formatMoney,
  parsePlanSheet,
  type BudgetCategory,
  type RawSheet,
} from '../domain';
import { buildPlanImportPreview } from './budgetImportData';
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
} from './texts';

const MAX_DISPLAYED_ISSUES = 50;

/** Podgląd i zapis planu rocznego z arkusza (T27, D30). */
export function BudgetPlanImport({
  sheet,
  categories,
  onImported,
}: {
  sheet: RawSheet;
  categories: readonly BudgetCategory[];
  onImported: (message: string) => void;
}): JSX.Element | null {
  const service = useCapitalService();
  const currentYear = Number(useToday().slice(0, 4));
  const [pickedYear, setPickedYear] = useState<number | null>(null);
  const [skipEmpty, setSkipEmpty] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [failed, setFailed] = useState(false);

  const defaultPlan = parsePlanSheet(sheet, currentYear);
  const yearOptions = defaultPlan?.yearAssumed
    ? [currentYear - 1, currentYear, currentYear + 1]
    : (defaultPlan?.years ?? []);
  const year =
    pickedYear ??
    (yearOptions.includes(currentYear) ? currentYear : (yearOptions[0] ?? currentYear));
  const plan = parsePlanSheet(sheet, year);
  const entries = usePlanEntries(year);
  if (!plan) {
    return null;
  }

  const preview = buildPlanImportPreview(plan, year, categories, entries ?? [], skipEmpty);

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
    <section className="import-card" aria-labelledby="plan-import-title">
      <h3 id="plan-import-title">{planImportTexts.title}</h3>
      <div className="field">
        <label htmlFor="plan-import-year">{planImportTexts.yearLabel}</label>
        <select
          id="plan-import-year"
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

      <div className="import-table-wrapper">
        <table className="import-table plan-import-table" aria-label={planImportTexts.tableLabel}>
          <thead>
            <tr>
              <th scope="col">{planImportTexts.categoryHeader}</th>
              <th scope="col">{planImportTexts.totalHeader}</th>
            </tr>
          </thead>
          <tbody>
            {preview.rows.map((row) => (
              <tr key={categoryKeyId(row.category)}>
                <th scope="row">
                  {row.category.name}
                  <span className="plan-import-kind">
                    {budgetTexts.kindTitles[row.category.kind]} ·{' '}
                    {row.isNew ? planImportTexts.statusNew : planImportTexts.statusExisting}
                  </span>
                </th>
                <td className="plan-amount">{formatMoney(row.totalMinor, BASE_CURRENCY)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="field field-checkbox">
        <input
          id="plan-import-skip-empty"
          type="checkbox"
          checked={skipEmpty}
          onChange={(event) => setSkipEmpty(event.target.checked)}
        />
        <label htmlFor="plan-import-skip-empty">{planImportTexts.skipEmpty}</label>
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
