import { useEffect, useId, useRef, useState, type JSX } from 'react';
import { useCapitalService, usePlanEntries } from '../app';
import {
  BASE_CURRENCY,
  formatMoney,
  type BudgetCategory,
  type BudgetKind,
  type BudgetPlanEntry,
} from '../domain';
import { buildPlanGrid } from './budgetPlanData';
import { buildProposalView, parseRate } from './budgetPlanProposalData';
import { downloadJsonFile } from './download';
import {
  budgetTexts,
  planProposalArchivedText,
  planProposalDeficitText,
  planProposalRateLabel,
  planProposalReplaceHint,
  planProposalReplaceLabel,
  planProposalSaveButton,
  planProposalSourceText,
  planProposalTexts,
  planProposalTitle,
  planTitle,
  texts,
} from './texts';

const KINDS: readonly BudgetKind[] = ['income', 'expense', 'savings'];

function money(amountMinor: number): string {
  return formatMoney(amountMinor, BASE_CURRENCY);
}

/** Pole bez `inputMode="decimal"`: ta klawiatura na iPhonie nie ma minusa. */
function RateInput({
  id,
  label,
  value,
  placeholder,
  className,
  onChange,
}: {
  id: string;
  label?: string;
  value: string;
  placeholder: string;
  className?: string;
  onChange: (value: string) => void;
}): JSX.Element {
  const invalid = !parseRate(value).ok;
  return (
    <>
      <input
        id={id}
        type="text"
        autoComplete="off"
        className={className}
        aria-label={label}
        value={value}
        placeholder={placeholder}
        aria-invalid={invalid ? 'true' : undefined}
        aria-describedby={invalid ? `${id}-error` : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {invalid ? (
        <p id={`${id}-error`} className="field-error plan-cell-error" role="alert">
          {planProposalTexts.invalidRate}
        </p>
      ) : null}
    </>
  );
}

/** Propozycja planu na rok po `sourceYear` z podglądem przed zapisem (T33, D35). */
export function BudgetPlanProposal({
  sourceYear,
  categories,
  sourceEntries,
  onCancel,
  onSaved,
}: {
  sourceYear: number;
  categories: readonly BudgetCategory[];
  sourceEntries: readonly BudgetPlanEntry[];
  onCancel: () => void;
  onSaved: (entries: number) => void;
}): JSX.Element {
  const service = useCapitalService();
  const id = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const year = sourceYear + 1;
  const targetEntries = usePlanEntries(year);
  const [kindRates, setKindRates] = useState<Record<BudgetKind, string>>({
    income: '0',
    expense: '0',
    savings: '0',
  });
  const [categoryRates, setCategoryRates] = useState<Record<string, string>>({});
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const view = targetEntries
    ? buildProposalView({
        sourceYear,
        categories,
        sourceEntries,
        targetEntries,
        texts: { kinds: kindRates, categories: categoryRates },
        replaceExisting,
      })
    : null;
  const proposal = view?.ok ? view.value.proposal : null;
  const sourceTotals = new Map(
    buildPlanGrid(categories, sourceEntries, sourceYear).sections.flatMap((section) =>
      section.rows.map((row) => [row.category.id, row.total] as const),
    ),
  );
  // Bez poprawnych procentów wiersze zostają, a kwoty zastępuje kreska.
  const grid = view?.ok ? view.value.grid : buildPlanGrid(categories, targetEntries ?? [], year);
  const amount = (value: number): string => (view?.ok ? money(value) : '—');

  async function handleSave(): Promise<void> {
    if (!proposal) {
      return;
    }
    setSaving(true);
    setFailed(false);
    try {
      if (replaceExisting && proposal.conflicts > 0) {
        const backup = await service.exportBackup();
        downloadJsonFile(backup.fileName, backup.json);
      }
      const result = await service.commitPlanProposal({ year, amounts: proposal.amounts });
      if (result.ok) {
        onSaved(result.value.entries);
        return;
      }
      setFailed(true);
    } catch {
      setFailed(true);
    }
    setSaving(false);
  }

  return (
    <section className="import-card plan-proposal" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`} ref={headingRef} tabIndex={-1}>
        {planProposalTitle(year)}
      </h3>
      <p className="empty-hint">{planProposalTexts.intro}</p>

      <fieldset className="form-fieldset">
        <legend className="form-legend">{planProposalTexts.ratesLegend}</legend>
        <div className="plan-proposal-rates">
          {KINDS.map((kind) => (
            <div key={kind} className="field">
              <label htmlFor={`${id}-${kind}`}>{budgetTexts.kindTitles[kind]}</label>
              <RateInput
                id={`${id}-${kind}`}
                value={kindRates[kind]}
                placeholder="0"
                onChange={(value) => setKindRates((prev) => ({ ...prev, [kind]: value }))}
              />
            </div>
          ))}
        </div>
      </fieldset>
      <p className="empty-hint">{planProposalTexts.categoryHint}</p>

      <div className="plan-table-wrapper plan-month plan-import-preview">
        <table className="plan-table" aria-label={planProposalTitle(year)}>
          {grid.sections.map((section) => (
            <tbody key={section.kind} aria-label={budgetTexts.kindTitles[section.kind]}>
              <tr className="plan-group-header">
                <th scope="rowgroup" className="plan-sticky">
                  {budgetTexts.kindTitles[section.kind]}
                </th>
                <th scope="col">{planProposalTexts.rateHeader}</th>
                <th scope="col">{planTitle(year)}</th>
              </tr>
              {section.rows.map((row) => {
                const source = sourceTotals.get(row.category.id) ?? 0;
                const editable = source > 0 && !row.readOnly;
                return (
                  <tr key={row.category.id}>
                    <th scope="row" className="plan-sticky">
                      {row.category.name}
                      {row.readOnly ? ` ${budgetTexts.planArchivedSuffix}` : ''}
                      <span className="plan-import-status">
                        {planProposalSourceText(
                          sourceYear,
                          source > 0 ? money(source) : planProposalTexts.noSource,
                        )}
                      </span>
                    </th>
                    <td>
                      {editable ? (
                        <RateInput
                          id={`${id}-${row.category.id}`}
                          label={planProposalRateLabel(row.category.name)}
                          className="plan-input plan-rate-input"
                          value={categoryRates[row.category.id] ?? ''}
                          placeholder={kindRates[section.kind].trim() || '0'}
                          onChange={(value) =>
                            setCategoryRates((prev) => ({ ...prev, [row.category.id]: value }))
                          }
                        />
                      ) : null}
                    </td>
                    <td className="plan-amount">{amount(row.total)}</td>
                  </tr>
                );
              })}
              <tr className="plan-group-total">
                <th scope="row" colSpan={2} className="plan-sticky">
                  {budgetTexts.planSectionTotal}
                </th>
                <td className="plan-amount">{amount(section.totals.total)}</td>
              </tr>
            </tbody>
          ))}
          <tbody>
            <tr className="plan-group-total plan-allocated">
              <th scope="row" colSpan={2} className="plan-sticky">
                {budgetTexts.planToBeAllocated}
              </th>
              <td
                className={`plan-amount${view?.ok && grid.toBeAllocated.total < 0 ? ' amount-negative' : ''}`}
              >
                {amount(grid.toBeAllocated.total)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {view?.ok && view.value.deficitMonths.length > 0 ? (
        <p role="status">{planProposalDeficitText(view.value.deficitMonths)}</p>
      ) : null}
      {proposal && proposal.skippedArchived > 0 ? (
        <p className="empty-hint">{planProposalArchivedText(proposal.skippedArchived)}</p>
      ) : null}
      {proposal && proposal.conflicts > 0 ? (
        <>
          <div className="field field-checkbox">
            <input
              id={`${id}-replace`}
              type="checkbox"
              checked={replaceExisting}
              aria-describedby={`${id}-replace-hint`}
              onChange={(event) => setReplaceExisting(event.target.checked)}
            />
            <label htmlFor={`${id}-replace`}>
              {planProposalReplaceLabel(year, proposal.conflicts)}
            </label>
          </div>
          <p id={`${id}-replace-hint`} className="empty-hint">
            {planProposalReplaceHint(replaceExisting)}
          </p>
        </>
      ) : null}
      {view && !view.ok && view.error === 'outOfRange' ? (
        <p className="form-alert" role="alert">
          {planProposalTexts.outOfRange}
        </p>
      ) : null}
      {failed ? (
        <p className="form-alert" role="alert">
          {planProposalTexts.saveError}
        </p>
      ) : null}
      <div className="form-actions import-actions">
        <button
          type="button"
          className="btn btn-primary"
          disabled={!proposal || proposal.amounts.length === 0 || saving}
          onClick={() => {
            void handleSave();
          }}
        >
          {planProposalSaveButton(year)}
        </button>
        <button type="button" className="btn btn-secondary" disabled={saving} onClick={onCancel}>
          {texts.cancelButton}
        </button>
        {proposal && proposal.amounts.length === 0 ? (
          <span className="empty-hint">{planProposalTexts.nothing}</span>
        ) : null}
      </div>
    </section>
  );
}
