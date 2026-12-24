import { useId, useState, type JSX } from 'react';
import { useToday } from '../app';
import { parsePastedPlan, type BudgetCategory, type BudgetKind } from '../domain';
import { BudgetPlanImport } from './BudgetPlanImport';
import { budgetTexts, planPasteTexts } from './texts';

const KINDS: readonly BudgetKind[] = ['income', 'expense', 'savings'];

/** Plan ze schowka: dowolna tabela z nazwami i kwotami (T28, D31). */
export function BudgetPlanPaste({
  categories,
}: {
  categories: readonly BudgetCategory[];
}): JSX.Element {
  const id = useId();
  const currentYear = Number(useToday().slice(0, 4));
  const [text, setText] = useState('');
  const [kind, setKind] = useState<BudgetKind>('expense');
  const [firstMonth, setFirstMonth] = useState(1);
  const [success, setSuccess] = useState<string | null>(null);

  const parse = (year: number) => parsePastedPlan(text, { year, kind, firstMonth });
  const plan = parse(currentYear);

  return (
    <>
      <section className="import-card" aria-labelledby={`${id}-title`}>
        <h3 id={`${id}-title`}>{planPasteTexts.title}</h3>
        <p id={`${id}-intro`} className="empty-hint">
          {planPasteTexts.intro}
        </p>
        <div className="field">
          <label htmlFor={`${id}-text`}>{planPasteTexts.fieldLabel}</label>
          <textarea
            id={`${id}-text`}
            className="plan-paste-input"
            aria-describedby={`${id}-intro`}
            spellCheck={false}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setSuccess(null);
            }}
          />
        </div>
        {plan?.needsKind ? (
          <div className="field">
            <label htmlFor={`${id}-kind`}>{planPasteTexts.kindLabel}</label>
            <select
              id={`${id}-kind`}
              value={kind}
              onChange={(event) => setKind(event.target.value as BudgetKind)}
            >
              {KINDS.map((option) => (
                <option key={option} value={option}>
                  {budgetTexts.kindTitles[option]}
                </option>
              ))}
            </select>
          </div>
        ) : null}
        {plan?.needsFirstMonth ? (
          <div className="field">
            <label htmlFor={`${id}-month`}>{planPasteTexts.firstMonthLabel}</label>
            <select
              id={`${id}-month`}
              value={firstMonth}
              onChange={(event) => setFirstMonth(Number(event.target.value))}
            >
              {budgetTexts.monthLong.map((name, index) => (
                <option key={name} value={index + 1}>
                  {name}
                </option>
              ))}
            </select>
          </div>
        ) : null}
        {text.trim() !== '' && !plan ? (
          <p className="form-alert" role="alert">
            {planPasteTexts.notRecognized}
          </p>
        ) : null}
        {success ? (
          <p className="import-success" role="status">
            {success}
          </p>
        ) : null}
      </section>
      {plan ? (
        <BudgetPlanImport
          parse={parse}
          categories={categories}
          onImported={(message) => {
            setText('');
            setSuccess(message);
          }}
        />
      ) : null}
    </>
  );
}
