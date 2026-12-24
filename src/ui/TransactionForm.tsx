import { useId, useRef, useState, type FormEvent, type JSX, type KeyboardEvent } from 'react';
import type { BudgetCommandResult, TransactionDraft } from '../app';
import {
  parseAmountInput,
  type BudgetCategory,
  type BudgetKind,
  type BudgetValidationIssue,
  type IsoDate,
  type Transaction,
} from '../domain';
import { amountErrorMessage, beforeStartYearText, budgetTexts, texts } from './texts';

const KINDS: readonly BudgetKind[] = ['income', 'expense', 'savings'];

export interface TransactionFormProps {
  legend: string;
  initial: {
    date: IsoDate;
    kind: BudgetKind;
    categoryId: string;
    amount: string;
    details: string;
  };
  /** Wszystkie kategorie (z archiwalnymi); formularz pokazuje aktywne wybranego rodzaju. */
  categories: readonly BudgetCategory[];
  /** Pierwszy dzień roku startowego; wcześniejsza transakcja nie byłaby widoczna (D33). */
  minDate: string;
  /** Przy edycji: obecna kategoria transakcji, dozwolona także, gdy jest archiwalna (D19). */
  currentCategoryId?: string;
  onSubmit: (draft: TransactionDraft) => Promise<BudgetCommandResult<Transaction>>;
  onSaved: (transaction: Transaction) => void;
  onCancel: () => void;
}

interface FieldErrors {
  date?: string;
  category?: string;
  amount?: string;
  details?: string;
  general?: string;
}

function toFieldErrors(issues: readonly BudgetValidationIssue[]): FieldErrors {
  const result: FieldErrors = {};
  for (const issue of issues) {
    if (issue.field === 'date') {
      result.date ??= budgetTexts.txErrors.invalidDate;
    } else if (issue.field === 'categoryId' || issue.field === 'kind') {
      result.category ??= budgetTexts.txErrors.category;
    } else if (issue.field === 'amountMinor') {
      result.amount ??=
        issue.code === 'invalidAmount'
          ? texts.validation.invalidAmount
          : budgetTexts.txErrors.positive;
    } else if (issue.field === 'details') {
      result.details ??= budgetTexts.txErrors.detailsTooLong;
    } else {
      result.general ??= budgetTexts.errors.fallback;
    }
  }
  return result;
}

export function TransactionForm({
  legend,
  initial,
  categories,
  minDate,
  currentCategoryId,
  onSubmit,
  onSaved,
  onCancel,
}: TransactionFormProps): JSX.Element {
  const [date, setDate] = useState(initial.date);
  const [kind, setKind] = useState<BudgetKind>(initial.kind);
  const [categoryId, setCategoryId] = useState(initial.categoryId);
  const [amount, setAmount] = useState(initial.amount);
  const [details, setDetails] = useState(initial.details);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const baseId = useId();
  const ids = {
    date: `${baseId}-date`,
    category: `${baseId}-category`,
    amount: `${baseId}-amount`,
    details: `${baseId}-details`,
    kind: `${baseId}-kind`,
  };
  const dateRef = useRef<HTMLInputElement>(null);
  const categoryRef = useRef<HTMLSelectElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const detailsRef = useRef<HTMLInputElement>(null);

  const options = categories
    .filter(
      (category) =>
        category.kind === kind && (!category.archived || category.id === currentCategoryId),
    )
    .sort((a, b) => a.order - b.order);

  function focusFirst(next: FieldErrors): void {
    if (next.date) dateRef.current?.focus();
    else if (next.category) categoryRef.current?.focus();
    else if (next.amount) amountRef.current?.focus();
    else if (next.details) detailsRef.current?.focus();
  }

  function clear(field: keyof FieldErrors): void {
    if (errors[field] || errors.general) {
      setErrors((prev) => ({ ...prev, [field]: undefined, general: undefined }));
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (submitting) {
      return;
    }

    const local: FieldErrors = {};
    if (date !== '' && date < minDate) {
      local.date = beforeStartYearText(minDate.slice(0, 4));
    }
    if (categoryId === '') {
      local.category = budgetTexts.txErrors.category;
    }
    const parsed = parseAmountInput(amount);
    if (!parsed.ok) {
      local.amount = amountErrorMessage(parsed.error);
    } else if (parsed.value <= 0) {
      local.amount = budgetTexts.txErrors.positive;
    }
    if (local.date || local.category || local.amount || !parsed.ok) {
      setErrors(local);
      focusFirst(local);
      return;
    }

    const draft: TransactionDraft = { date, kind, categoryId, amountMinor: parsed.value };
    if (details.trim() !== '') {
      draft.details = details;
    }

    setSubmitting(true);
    try {
      const result = await onSubmit(draft);
      if (!result.ok) {
        const next = toFieldErrors(result.error);
        setErrors(next);
        focusFirst(next);
        return;
      }
      setErrors({});
      onSaved(result.value);
    } catch {
      setErrors({ general: budgetTexts.commandError });
    } finally {
      setSubmitting(false);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLFormElement>): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      onCancel();
    }
  }

  function errorText(field: keyof FieldErrors, id: string): JSX.Element | null {
    const message = errors[field];
    return message ? (
      <p id={`${id}-error`} className="field-error">
        {message}
      </p>
    ) : null;
  }

  function invalidProps(field: keyof FieldErrors, id: string) {
    return errors[field]
      ? { 'aria-invalid': 'true' as const, 'aria-describedby': `${id}-error` }
      : {};
  }

  return (
    <form
      className="inline-form transaction-form"
      onSubmit={handleSubmit}
      onKeyDown={handleKeyDown}
      noValidate
    >
      <fieldset className="form-fieldset">
        <legend className="form-legend">{legend}</legend>

        <fieldset className="form-fieldset budget-radio-group transaction-kind">
          <legend className="form-legend">{budgetTexts.txKindLabel}</legend>
          {KINDS.map((value) => (
            <label key={value} className="radio-option">
              <input
                type="radio"
                name={ids.kind}
                value={value}
                checked={kind === value}
                onChange={() => {
                  setKind(value);
                  const current = categories.find((c) => c.id === categoryId);
                  if (current && current.kind !== value) {
                    setCategoryId('');
                  }
                  clear('category');
                }}
              />
              {budgetTexts.kindSingular[value]}
            </label>
          ))}
        </fieldset>

        <div className="form-row">
          <div className="field field-date">
            <label htmlFor={ids.date}>{budgetTexts.txDateLabel}</label>
            <input
              ref={dateRef}
              id={ids.date}
              type="date"
              value={date}
              onChange={(event) => {
                setDate(event.target.value);
                clear('date');
              }}
              {...invalidProps('date', ids.date)}
            />
            {errorText('date', ids.date)}
          </div>

          <div className="field field-grow">
            <label htmlFor={ids.category}>{budgetTexts.txCategoryLabel}</label>
            <select
              ref={categoryRef}
              id={ids.category}
              value={categoryId}
              onChange={(event) => {
                setCategoryId(event.target.value);
                clear('category');
              }}
              {...invalidProps('category', ids.category)}
            >
              <option value="">{budgetTexts.txCategoryPlaceholder}</option>
              {options.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                  {category.archived ? ` ${budgetTexts.planArchivedSuffix}` : ''}
                </option>
              ))}
            </select>
            {errorText('category', ids.category)}
          </div>

          <div className="field field-amount">
            <label htmlFor={ids.amount}>{budgetTexts.txAmountLabel}</label>
            <input
              ref={amountRef}
              id={ids.amount}
              type="text"
              inputMode="decimal"
              value={amount}
              onChange={(event) => {
                setAmount(event.target.value);
                clear('amount');
              }}
              {...invalidProps('amount', ids.amount)}
            />
            {errorText('amount', ids.amount)}
          </div>

          <div className="field field-grow">
            <label htmlFor={ids.details}>{budgetTexts.txDetailsLabel}</label>
            <input
              ref={detailsRef}
              id={ids.details}
              type="text"
              value={details}
              onChange={(event) => {
                setDetails(event.target.value);
                clear('details');
              }}
              {...invalidProps('details', ids.details)}
            />
            {errorText('details', ids.details)}
          </div>
        </div>

        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {texts.saveButton}
          </button>
          <button type="button" className="btn btn-secondary" onClick={onCancel}>
            {texts.cancelButton}
          </button>
        </div>

        {errors.general ? (
          <p className="form-alert" role="alert">
            {errors.general}
          </p>
        ) : null}
      </fieldset>
    </form>
  );
}
