import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type JSX,
  type KeyboardEvent,
} from 'react';
import type { AssetClass, AssetClassInput, ValidationCode, ValidationIssue } from '../domain';
import type { CommandResult } from '../app';
import { DEFAULT_CLASS_COLOR, texts, validationMessage } from './texts';

interface AssetClassFormProps {
  initialName?: string;
  initialColor?: string;
  submitLabel: string;
  legend?: string;
  autoFocusName?: boolean;
  resetOnSuccess?: boolean;
  onSubmit: (input: AssetClassInput) => Promise<CommandResult<AssetClass>>;
  onCancel?: () => void;
}

type FieldErrors = Partial<Record<'name' | 'color', ValidationCode>>;

function toFieldErrors(issues: ValidationIssue[]): FieldErrors {
  const result: FieldErrors = {};
  for (const issue of issues) {
    if (issue.field === 'name' && !result.name) {
      result.name = issue.code;
    } else if (issue.field === 'color' && !result.color) {
      result.color = issue.code;
    }
  }
  return result;
}

export function AssetClassForm({
  initialName = '',
  initialColor = DEFAULT_CLASS_COLOR,
  submitLabel,
  legend,
  autoFocusName = false,
  resetOnSuccess = false,
  onSubmit,
  onCancel,
}: AssetClassFormProps): JSX.Element {
  const [name, setName] = useState(initialName);
  const [color, setColor] = useState(initialColor);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const nameId = useId();
  const colorId = useId();
  const nameErrorId = useId();
  const colorErrorId = useId();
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
      const result = await onSubmit({ name, color });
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
        setColor(DEFAULT_CLASS_COLOR);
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
        <label htmlFor={nameId}>{texts.classNameLabel}</label>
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

      <div className="field field-color">
        <label htmlFor={colorId}>{texts.classColorLabel}</label>
        <input
          id={colorId}
          type="color"
          value={color}
          onChange={(event) => {
            setColor(event.target.value);
            if (errors.color) {
              setErrors((prev) => ({ ...prev, color: undefined }));
            }
          }}
          aria-invalid={errors.color ? 'true' : undefined}
          aria-describedby={errors.color ? colorErrorId : undefined}
        />
        {errors.color ? (
          <p id={colorErrorId} className="field-error">
            {validationMessage(errors.color)}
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
