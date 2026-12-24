import { useMemo, useState, type ChangeEvent, type JSX } from 'react';
import {
  parseImportFile,
  useBudgetCategories,
  useCapitalService,
  useImportBatches,
  useToday,
  useTransactions,
} from '../app';
import {
  buildTransactionImport,
  categoryKeyId,
  guessColumnMapping,
  isMappingComplete,
  parsePlanSheet,
  suggestCategoryResolutions,
  type CategoryResolution,
  type ColumnMapping,
  type ImportField,
  type ImportParseError,
  type RawWorkbook,
} from '../domain';
import { BudgetPlanImport } from './BudgetPlanImport';
import { BudgetPlanPaste } from './BudgetPlanPaste';
import { downloadJsonFile } from './download';
import { Segmented } from './Segmented';
import {
  categoryRowCounts,
  columnOptions,
  defaultSheetIndex,
  headerRowOptions,
  planSheetIndex,
  resolutionOptions,
  resolutionValue,
} from './budgetImportData';
import {
  budgetTexts,
  formatLocalDateTime,
  importBatchBackupText,
  importBatchSummary,
  importCommitButton,
  importInvalidNote,
  importIssueText,
  importMoreIssuesText,
  importSkipDuplicatesLabel,
  importSuccessText,
  importTexts,
  importUndoConfirmText,
  importUndoLabel,
  importUndoneText,
  planImportTexts,
} from './texts';

const FIELDS: readonly ImportField[] = ['date', 'kind', 'category', 'amount', 'details'];
const MAX_DISPLAYED_ISSUES = 50;

const TARGET_OPTIONS = [
  { value: 'transactions', label: planImportTexts.targetTransactions },
  { value: 'plan', label: planImportTexts.targetPlan },
] as const;

type Notice = { tone: 'success' | 'error'; text: string } | null;

function initialMapping(workbook: RawWorkbook, sheetIndex: number): ColumnMapping {
  const sheet = workbook.sheets[sheetIndex];
  return (sheet && guessColumnMapping(sheet)) ?? { headerRow: 0, columns: {} };
}

export function BudgetImportSection(): JSX.Element {
  const service = useCapitalService();
  const categories = useBudgetCategories({ includeArchived: true });
  const transactions = useTransactions();
  const batches = useImportBatches();
  const currentYear = Number(useToday().slice(0, 4));

  const [reading, setReading] = useState(false);
  const [parseError, setParseError] = useState<ImportParseError | null>(null);
  const [workbook, setWorkbook] = useState<RawWorkbook | null>(null);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [mapping, setMapping] = useState<ColumnMapping>({ headerRow: 0, columns: {} });
  const [choices, setChoices] = useState<Map<string, CategoryResolution>>(new Map());
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [absoluteAmounts, setAbsoluteAmounts] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [confirmUndoId, setConfirmUndoId] = useState<string | null>(null);
  const [undoNotice, setUndoNotice] = useState<Notice>(null);
  const [fileInputKey, setFileInputKey] = useState(0);

  const sheet = workbook?.sheets[sheetIndex];
  const mappingComplete = isMappingComplete(mapping);
  const planIndex = useMemo(
    () => (workbook ? planSheetIndex(workbook, currentYear) : -1),
    [workbook, currentYear],
  );
  // Arkusz z planem rocznym nie ma kolumn transakcji, więc ma osobny podgląd (T27).
  const isPlan = useMemo(
    () => sheet !== undefined && parsePlanSheet(sheet, currentYear) !== null,
    [sheet, currentYear],
  );

  const report = useMemo(() => {
    if (!sheet || isPlan || !mappingComplete || !categories || !transactions) return null;
    return buildTransactionImport({
      sheet,
      mapping,
      resolutions: choices,
      categories,
      transactions,
      absoluteAmounts,
    });
  }, [sheet, isPlan, mapping, mappingComplete, choices, categories, transactions, absoluteAmounts]);

  // Pełna mapa decyzji (wybory użytkownika + sugestie), przekazywana do zapisu (T20).
  const resolutions = useMemo(() => {
    const full = new Map<string, CategoryResolution>();
    if (!report || !categories) return full;
    const suggested = suggestCategoryResolutions(report.categoryKeys, categories);
    for (const key of report.categoryKeys) {
      const id = categoryKeyId(key);
      full.set(id, choices.get(id) ?? suggested.get(id) ?? { action: 'create' });
    }
    return full;
  }, [report, categories, choices]);

  const rowCounts = useMemo(
    () =>
      sheet && mappingComplete ? categoryRowCounts(sheet, mapping) : new Map<string, number>(),
    [sheet, mapping, mappingComplete],
  );

  const importCount = report
    ? report.drafts.filter((d) => !(skipDuplicates && d.duplicateOfExisting)).length
    : 0;

  function resetWizard(): void {
    setWorkbook(null);
    setSheetIndex(0);
    setMapping({ headerRow: 0, columns: {} });
    setChoices(new Map());
    setSkipDuplicates(true);
    setAbsoluteAmounts(false);
    setParseError(null);
    setFileInputKey((k) => k + 1);
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    if (!file) return;
    setNotice(null);
    setParseError(null);
    setWorkbook(null);
    setReading(true);
    try {
      const result = await parseImportFile(file);
      if (!result.ok) {
        setParseError(result.error);
        return;
      }
      const index = defaultSheetIndex(result.value);
      setWorkbook(result.value);
      setSheetIndex(index);
      setMapping(initialMapping(result.value, index));
      setChoices(new Map());
    } catch {
      setParseError('unreadable');
    } finally {
      setReading(false);
    }
  }

  function handleSheet(index: number): void {
    if (!workbook) return;
    setSheetIndex(index);
    setMapping(initialMapping(workbook, index));
    setChoices(new Map());
  }

  function handleColumn(field: ImportField, value: string): void {
    setMapping((prev) => {
      const columns = { ...prev.columns };
      if (value === '') delete columns[field];
      else columns[field] = Number(value);
      return { ...prev, columns };
    });
  }

  function handleChoice(keyId: string, resolution: CategoryResolution): void {
    setChoices((prev) => new Map(prev).set(keyId, resolution));
  }

  async function handleCommit(): Promise<void> {
    if (!report || !workbook || importCount === 0) return;
    setCommitting(true);
    setNotice(null);
    try {
      const backup = await service.exportBackup();
      downloadJsonFile(backup.fileName, backup.json);
      const result = await service.commitTransactionImport({
        report,
        resolutions,
        source: workbook.source,
        fileName: workbook.fileName,
        backupRef: backup.fileName,
        skipDuplicates,
      });
      if (result.ok) {
        resetWizard();
        setNotice({
          tone: 'success',
          text: importSuccessText(
            result.value.counts.transactions,
            result.value.counts.categories,
            backup.fileName,
          ),
        });
      } else if (result.error === 'staleCategories') {
        setChoices(new Map());
        setNotice({ tone: 'error', text: importTexts.staleCategories });
      } else {
        setNotice({ tone: 'error', text: importTexts.commitError });
      }
    } catch {
      setNotice({ tone: 'error', text: importTexts.commitError });
    } finally {
      setCommitting(false);
    }
  }

  async function handleUndo(batchId: string): Promise<void> {
    setUndoNotice(null);
    try {
      const result = await service.undoImportBatch(batchId);
      setUndoNotice(
        result.ok
          ? {
              tone: 'success',
              text: importUndoneText(
                result.value.transactions,
                result.value.categories,
                result.value.keptCategories,
              ),
            }
          : { tone: 'error', text: importTexts.undoNotFound },
      );
    } catch {
      setUndoNotice({ tone: 'error', text: importTexts.commitError });
    } finally {
      setConfirmUndoId(null);
    }
  }

  const options = sheet ? columnOptions(sheet, mapping.headerRow) : [];

  return (
    <div className="budget-import">
      <section className="import-card" aria-labelledby="import-title">
        <h3 id="import-title">{importTexts.title}</h3>
        <p className="empty-hint">{importTexts.intro}</p>
        <div className="field">
          <label htmlFor="import-file">{importTexts.fileLabel}</label>
          <input
            key={fileInputKey}
            id="import-file"
            type="file"
            accept=".xlsx,.csv"
            disabled={reading || committing}
            onChange={(event) => {
              void handleFile(event);
            }}
          />
        </div>
        {reading ? <p role="status">{importTexts.reading}</p> : null}
        {parseError ? (
          <p className="form-alert" role="alert">
            {importTexts.parseErrors[parseError]}
          </p>
        ) : null}
        {notice ? (
          <p
            className={notice.tone === 'error' ? 'form-alert' : 'import-success'}
            role={notice.tone === 'error' ? 'alert' : 'status'}
          >
            {notice.text}
          </p>
        ) : null}

        {workbook && sheet ? (
          <>
            {planIndex !== -1 && workbook.sheets.length > 1 ? (
              <Segmented
                label={planImportTexts.targetLabel}
                options={TARGET_OPTIONS}
                value={isPlan ? 'plan' : 'transactions'}
                onChange={(target) =>
                  handleSheet(target === 'plan' ? planIndex : defaultSheetIndex(workbook))
                }
              />
            ) : null}
            {workbook.sheets.length > 1 ? (
              <div className="field">
                <label htmlFor="import-sheet">{importTexts.sheetLabel}</label>
                <select
                  id="import-sheet"
                  value={sheetIndex}
                  onChange={(e) => handleSheet(Number(e.target.value))}
                >
                  {workbook.sheets.map((s, i) => (
                    <option key={s.name} value={i}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            {isPlan ? null : (
              <>
                <fieldset className="form-fieldset import-columns">
                  <legend className="form-legend">{importTexts.columnsTitle}</legend>
                  <div className="field">
                    <label htmlFor="import-header-row">{importTexts.headerRowLabel}</label>
                    <select
                      id="import-header-row"
                      value={mapping.headerRow}
                      onChange={(e) =>
                        setMapping((prev) => ({ ...prev, headerRow: Number(e.target.value) }))
                      }
                    >
                      {headerRowOptions(sheet).map((i) => (
                        <option key={i} value={i}>
                          {i + 1}
                        </option>
                      ))}
                    </select>
                  </div>
                  {FIELDS.map((field) => (
                    <div className="field" key={field}>
                      <label htmlFor={`import-col-${field}`}>
                        {importTexts.fieldLabels[field]}
                      </label>
                      <select
                        id={`import-col-${field}`}
                        value={mapping.columns[field] ?? ''}
                        onChange={(e) => handleColumn(field, e.target.value)}
                      >
                        <option value="">{importTexts.noColumn}</option>
                        {options.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </fieldset>
                {!mappingComplete ? (
                  <p className="form-alert" role="alert">
                    {importTexts.mappingIncomplete}
                  </p>
                ) : null}
              </>
            )}
          </>
        ) : null}
      </section>

      {isPlan && sheet && categories ? (
        <BudgetPlanImport
          key={sheetIndex}
          parse={(year) => parsePlanSheet(sheet, year)}
          categories={categories}
          onImported={(text) => {
            resetWizard();
            setNotice({ tone: 'success', text });
          }}
        />
      ) : null}

      {!workbook && categories ? <BudgetPlanPaste categories={categories} /> : null}

      {report && categories ? (
        <>
          <section className="import-card" aria-labelledby="import-categories-title">
            <h3 id="import-categories-title">{importTexts.categoriesTitle}</h3>
            {report.categoryKeys.length === 0 ? (
              <p className="empty-hint">{importTexts.noCategories}</p>
            ) : (
              <div className="import-table-wrapper">
                <table className="import-table">
                  <thead>
                    <tr>
                      <th scope="col">{importTexts.categoryKindHeader}</th>
                      <th scope="col">{importTexts.categoryNameHeader}</th>
                      <th scope="col">{importTexts.categoryRowsHeader}</th>
                      <th scope="col">{importTexts.categoryActionHeader}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.categoryKeys.map((key) => {
                      const id = categoryKeyId(key);
                      const current = resolutions.get(id) ?? { action: 'create' };
                      const keyOptions = resolutionOptions(key, categories);
                      return (
                        <tr key={id}>
                          <td>{budgetTexts.kindTitles[key.kind]}</td>
                          <th scope="row">{key.name}</th>
                          <td>{rowCounts.get(id) ?? 0}</td>
                          <td>
                            <select
                              aria-label={`${importTexts.categoryActionHeader}: ${key.name}`}
                              value={resolutionValue(current)}
                              onChange={(e) => {
                                const picked = keyOptions.find((o) => o.value === e.target.value);
                                if (picked) handleChoice(id, picked.resolution);
                              }}
                            >
                              {keyOptions.map((o) => (
                                <option key={o.value} value={o.value}>
                                  {o.label}
                                </option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="import-card" aria-labelledby="import-report-title">
            <h3 id="import-report-title">{importTexts.reportTitle}</h3>
            <dl className="import-counts">
              {(
                [
                  [importTexts.countDataRows, report.counts.dataRows],
                  [importTexts.countValid, report.counts.valid],
                  [importTexts.countInvalid, report.counts.invalid],
                  [importTexts.countSkipped, report.counts.skipped],
                  [importTexts.countDuplicates, report.counts.duplicates],
                ] as const
              ).map(([label, value]) => (
                <div className="import-count" key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            {report.issues.length > 0 ? (
              <div aria-labelledby="import-issues-title">
                <h4 id="import-issues-title">{importTexts.issuesTitle}</h4>
                <ul className="import-issues">
                  {report.issues.slice(0, MAX_DISPLAYED_ISSUES).map((issue) => (
                    <li key={`${issue.row}-${issue.field}`}>
                      {importIssueText(issue.row, issue.field, issue.code)}
                    </li>
                  ))}
                </ul>
                {report.issues.length > MAX_DISPLAYED_ISSUES ? (
                  <p className="empty-hint">
                    {importMoreIssuesText(report.issues.length - MAX_DISPLAYED_ISSUES)}
                  </p>
                ) : null}
              </div>
            ) : null}
            <div className="field field-checkbox">
              <input
                id="import-skip-duplicates"
                type="checkbox"
                checked={skipDuplicates}
                onChange={(e) => setSkipDuplicates(e.target.checked)}
              />
              <label htmlFor="import-skip-duplicates">
                {importSkipDuplicatesLabel(report.counts.duplicates)}
              </label>
            </div>
            <div className="field field-checkbox">
              <input
                id="import-absolute"
                type="checkbox"
                checked={absoluteAmounts}
                onChange={(e) => setAbsoluteAmounts(e.target.checked)}
              />
              <label htmlFor="import-absolute">{importTexts.absoluteLabel}</label>
            </div>
            <div className="form-actions import-actions">
              <button
                type="button"
                className="btn btn-primary"
                disabled={importCount === 0 || committing}
                onClick={() => {
                  void handleCommit();
                }}
              >
                {importCommitButton(importCount)}
              </button>
              {report.counts.invalid > 0 ? (
                <span className="empty-hint">{importInvalidNote(report.counts.invalid)}</span>
              ) : null}
            </div>
          </section>
        </>
      ) : null}

      <section className="import-card" aria-labelledby="import-batches-title">
        <h3 id="import-batches-title">{importTexts.batchesTitle}</h3>
        {undoNotice ? (
          <p
            className={undoNotice.tone === 'error' ? 'form-alert' : 'import-success'}
            role={undoNotice.tone === 'error' ? 'alert' : 'status'}
          >
            {undoNotice.text}
          </p>
        ) : null}
        {batches === undefined ? (
          <p className="empty-hint">{budgetTexts.loading}</p>
        ) : batches.length === 0 ? (
          <p className="empty-hint">{importTexts.batchesEmpty}</p>
        ) : (
          <ul className="import-batches">
            {batches.map((batch) => {
              const when = formatLocalDateTime(batch.importedAt) ?? batch.importedAt;
              return (
                <li key={batch.id} className="import-batch">
                  <div className="import-batch-info">
                    <span className="import-batch-file">{batch.fileName}</span>
                    <span className="import-batch-date">{when}</span>
                    <span>
                      {importBatchSummary(batch.counts.transactions, batch.counts.categories)}
                    </span>
                    <span className="empty-hint">{importBatchBackupText(batch.backupRef)}</span>
                  </div>
                  {confirmUndoId === batch.id ? (
                    <div
                      className="import-undo-confirm"
                      role="group"
                      aria-label={importTexts.undoButton}
                    >
                      <p>{importUndoConfirmText(batch.counts.transactions)}</p>
                      <div className="action-group">
                        <button
                          type="button"
                          className="btn btn-danger"
                          onClick={() => {
                            void handleUndo(batch.id);
                          }}
                        >
                          {importTexts.undoConfirmButton}
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => setConfirmUndoId(null)}
                        >
                          {importTexts.undoCancelButton}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      aria-label={importUndoLabel(batch.fileName, when)}
                      onClick={() => {
                        setUndoNotice(null);
                        setConfirmUndoId(batch.id);
                      }}
                    >
                      {importTexts.undoButton}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
