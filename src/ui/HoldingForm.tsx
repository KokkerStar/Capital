import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type JSX,
  type KeyboardEvent,
} from 'react';
import type { Holding, ValidationCode, ValidationIssue } from '../domain';
import type { CommandResult } from '../app';
import { texts, validationMessage } from './texts';

interface HoldingFormProps {
  initialName?: string;
  initialNote?: string;
  submitLabel: string;
  legend?: string;
  autoFocusName?: boolean;
  resetOnSuccess?: boolean;
  onSubmit: (input: { name: string; note?: string }) => Promise<CommandResult<Holding>>;
  onCancel?: () => void;
}

type FieldErrors = Partial<Record<'name' | 'note', ValidationCode>>;

function toFieldErrors(issues: ValidationIssue[]): FieldErrors {
  const result: FieldErrors = {};
  for (const issue of issues) {
    if (issue.field === 'name' && !result.name) {
      result.name = issue.code;
    } else if (issue.field === 'note' && !result.note) {
      result.note = issue.code;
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
  onSubmit,
  onCancel,
}: HoldingFormProps): JSX.Element {
  const [name, setName] = useState(initialName);
  const [note, setNote] = useState(initialNote);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const nameId = useId();
  const noteId = useId();
  const nameErrorId = useId();
  const noteErrorId = useId();
  const nameInputRef = useRef<HTMLInputElement>(null);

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
    setSubmitting(true);
    try {
      const result = await onSubmit({ name, note });
      if (!result.ok) {
        const nextErrors = toFieldErrors(result.error);
        setErrors(nextErrors);
        if (nextErrors.name) {
          nameInputRef.current?.focus();
        }
        return;
      }
      setErrors({});
      if (resetOnSuccess) {
        setName('');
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
            {validationMessage(errors.name)}
          </p>
        ) : null}
      </div>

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
            {validationMessage(errors.note)}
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
