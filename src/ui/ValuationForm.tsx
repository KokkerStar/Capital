import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type JSX,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import { parseAmountInput, type IsoDate, type ValidationIssue, type Valuation } from '../domain';
import type { CommandResult, ValuationDraft } from '../app';
import { amountErrorMessage, texts, validationMessage } from './texts';

export interface ValuationFormProps {
  initialAmount?: string;
  initialDate: IsoDate;
  maxDate: IsoDate;
  submitLabel: string;
  legend?: string;
  autoFocusAmount?: boolean;
  resetOnSuccess?: boolean;
  amountInputRef?: RefObject<HTMLInputElement | null>;
  onSubmit: (draft: ValuationDraft) => Promise<CommandResult<Valuation>>;
  onCancel?: () => void;
}

interface FieldErrors {
  amount?: string;
  date?: string;
  general?: string;
}

function toFieldErrors(issues: ValidationIssue[]): FieldErrors {
  const result: FieldErrors = {};
  for (const issue of issues) {
    if (issue.field === 'amountMinor' && !result.amount) {
      result.amount = validationMessage(issue.code);
    } else if (issue.field === 'date' && !result.date) {
      result.date = validationMessage(issue.code);
    } else if (!result.general) {
      result.general = validationMessage(issue.code);
    }
  }
  return result;
}

export function ValuationForm({
  initialAmount = '',
  initialDate,
  maxDate,
  submitLabel,
  legend,
  autoFocusAmount = false,
  resetOnSuccess = false,
  amountInputRef,
  onSubmit,
  onCancel,
}: ValuationFormProps): JSX.Element {
  const [amount, setAmount] = useState(initialAmount);
  const [date, setDate] = useState(initialDate);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const amountId = useId();
  const dateId = useId();
  const amountErrorId = useId();
  const dateErrorId = useId();

  const internalAmountRef = useRef<HTMLInputElement>(null);
  const resolvedAmountRef = amountInputRef ?? internalAmountRef;
  const dateInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocusAmount) {
      resolvedAmountRef.current?.focus();
    }
  }, [autoFocusAmount, resolvedAmountRef]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (submitting) {
      return;
    }

    const parsed = parseAmountInput(amount);
    if (!parsed.ok) {
      setErrors({ amount: amountErrorMessage(parsed.error) });
      resolvedAmountRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const result = await onSubmit({
        date,
        amountMinor: parsed.value,
      });
      if (!result.ok) {
        const nextErrors = toFieldErrors(result.error);
        setErrors(nextErrors);
        if (nextErrors.amount) {
          resolvedAmountRef.current?.focus();
        } else if (nextErrors.date) {
          dateInputRef.current?.focus();
        }
        return;
      }

      setErrors({});
      if (resetOnSuccess) {
        setAmount('');
        setDate(maxDate);
        resolvedAmountRef.current?.focus();
      }
    } catch {
      setErrors({ general: texts.commandError });
    } finally {
      setSubmitting(false);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLFormElement>): void {
    if (onCancel && event.key === 'Escape') {
      event.preventDefault();
      onCancel();
    }
  }

  const content = (
    <>
      <div className="form-row">
        <div className="field field-amount">
          <label htmlFor={amountId}>{texts.valuationAmountLabel}</label>
          <input
            ref={resolvedAmountRef}
            id={amountId}
            type="text"
            inputMode="decimal"
            value={amount}
            onChange={(event) => {
              setAmount(event.target.value);
              if (errors.amount || errors.general) {
                setErrors((prev) => ({ ...prev, amount: undefined, general: undefined }));
              }
            }}
            aria-invalid={errors.amount ? 'true' : undefined}
            aria-describedby={errors.amount ? amountErrorId : undefined}
          />
          {errors.amount ? (
            <p id={amountErrorId} className="field-error">
              {errors.amount}
            </p>
          ) : null}
        </div>

        <div className="field field-date">
          <label htmlFor={dateId}>{texts.valuationDateLabel}</label>
          <input
            ref={dateInputRef}
            id={dateId}
            type="date"
            max={maxDate}
            value={date}
            onChange={(event) => {
              setDate(event.target.value);
              if (errors.date || errors.general) {
                setErrors((prev) => ({ ...prev, date: undefined, general: undefined }));
              }
            }}
            aria-invalid={errors.date ? 'true' : undefined}
            aria-describedby={errors.date ? dateErrorId : undefined}
          />
          {errors.date ? (
            <p id={dateErrorId} className="field-error">
              {errors.date}
            </p>
          ) : null}
        </div>

        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitLabel}
          </button>
          {onCancel ? (
            <button type="button" className="btn btn-secondary" onClick={onCancel}>
              {texts.cancelButton}
            </button>
          ) : null}
        </div>
      </div>

      {errors.general ? (
        <p className="form-alert" role="alert">
          {errors.general}
        </p>
      ) : null}
    </>
  );

  return (
    <form className="inline-form" onSubmit={handleSubmit} onKeyDown={handleKeyDown} noValidate>
      {legend ? (
        <fieldset className="form-fieldset">
          <legend className="form-legend">{legend}</legend>
          {content}
        </fieldset>
      ) : (
        content
      )}
    </form>
  );
}
