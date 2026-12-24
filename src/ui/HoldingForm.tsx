import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type JSX,
  type KeyboardEvent,
} from 'react';
import { parseAmountInput, type Holding, type ValidationIssue } from '../domain';
import type { CommandResult } from '../app';
import { amountErrorMessage, texts, validationMessage } from './texts';

export interface HoldingFormValues {
  name: string;
  note?: string;
  /** Tylko z `withValue` i tylko, gdy pole nie jest puste. */
  initialAmountMinor?: number;
}

interface HoldingFormProps {
  initialName?: string;
  initialNote?: string;
  submitLabel: string;
  legend?: string;
  autoFocusName?: boolean;
  resetOnSuccess?: boolean;
  /** Nieobowiązkowe pole „Wartość” (D41); tylko przy dodawaniu pozycji. */
  withValue?: boolean;
  onSubmit: (input: HoldingFormValues) => Promise<CommandResult<Holding>>;
  onCancel?: () => void;
}

type FieldErrors = Partial<Record<'name' | 'value' | 'note', string>>;

function toFieldErrors(issues: ValidationIssue[]): FieldErrors {
  const result: FieldErrors = {};
  for (const issue of issues) {
    if (issue.field === 'name' && !result.name) {
      result.name = validationMessage(issue.code);
    } else if (issue.field === 'amountMinor' && !result.value) {
      result.value = validationMessage(issue.code);
    } else if (issue.field === 'note' && !result.note) {
      result.note = validationMessage(issue.code);
    }
  }
  return result;
}

export function HoldingForm({
  initialName = '',
  initialNote = '',
  submitLabel,
  legend,
  autoFocusName = false,
  resetOnSuccess = false,
  withValue = false,
  onSubmit,
  onCancel,
}: HoldingFormProps): JSX.Element {
  const [name, setName] = useState(initialName);
  const [value, setValue] = useState('');
  const [note, setNote] = useState(initialNote);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const nameId = useId();
  const valueId = useId();
  const noteId = useId();
  const nameErrorId = useId();
  const valueErrorId = useId();
  const noteErrorId = useId();
  const nameInputRef = useRef<HTMLInputElement>(null);
  const valueInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocusName) {
      nameInputRef.current?.focus();
    }
  }, [autoFocusName]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (submitting) {
      return;
    }
    const input: HoldingFormValues = { name, note };
    if (withValue && value.trim() !== '') {
      const parsed = parseAmountInput(value);
      if (!parsed.ok) {
        const nextErrors: FieldErrors = { value: amountErrorMessage(parsed.error) };
        if (name.trim() === '') {
          nextErrors.name = validationMessage('required');
        }
        setErrors(nextErrors);
        (nextErrors.name ? nameInputRef : valueInputRef).current?.focus();
        return;
      }
      input.initialAmountMinor = parsed.value;
    }
    setSubmitting(true);
    try {
      const result = await onSubmit(input);
      if (!result.ok) {
        const nextErrors = toFieldErrors(result.error);
        setErrors(nextErrors);
        if (nextErrors.name) {
          nameInputRef.current?.focus();
        } else if (nextErrors.value) {
          valueInputRef.current?.focus();
        }
        return;
      }
      setErrors({});
      if (resetOnSuccess) {
        setName('');
        setValue('');
        setNote('');
        nameInputRef.current?.focus();
      }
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
    <div className="form-row">
      <div className="field field-grow">
        <label htmlFor={nameId}>{texts.holdingNameLabel}</label>
        <input
          ref={nameInputRef}
          id={nameId}
          type="text"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            if (errors.name) {
              setErrors((prev) => ({ ...prev, name: undefined }));
            }
          }}
          aria-invalid={errors.name ? 'true' : undefined}
          aria-describedby={errors.name ? nameErrorId : undefined}
        />
        {errors.name ? (
          <p id={nameErrorId} className="field-error">
            {errors.name}
          </p>
        ) : null}
      </div>

      {withValue ? (
        <div className="field field-amount">
          <label htmlFor={valueId}>{texts.holdingValueLabel}</label>
          <input
            ref={valueInputRef}
            id={valueId}
            type="text"
            inputMode="decimal"
            placeholder={texts.holdingValuePlaceholder}
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              if (errors.value) {
                setErrors((prev) => ({ ...prev, value: undefined }));
              }
            }}
            aria-invalid={errors.value ? 'true' : undefined}
            aria-describedby={errors.value ? valueErrorId : undefined}
          />
          {errors.value ? (
            <p id={valueErrorId} className="field-error">
              {errors.value}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="field field-grow">
        <label htmlFor={noteId}>{texts.holdingNoteLabel}</label>
        <input
          id={noteId}
          type="text"
          value={note}
          onChange={(event) => {
            setNote(event.target.value);
            if (errors.note) {
              setErrors((prev) => ({ ...prev, note: undefined }));
            }
          }}
          aria-invalid={errors.note ? 'true' : undefined}
          aria-describedby={errors.note ? noteErrorId : undefined}
        />
        {errors.note ? (
          <p id={noteErrorId} className="field-error">
            {errors.note}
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
