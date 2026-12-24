import { useEffect, useId, useRef, useState, type JSX, type KeyboardEvent } from 'react';
import { formatAmountInput, parseAmountInput, type AmountParseError } from '../domain';
import { amountErrorMessage, budgetTexts, texts } from './texts';

type CellError = AmountParseError | 'negative' | 'failed';

interface PlanCellProps {
  label: string;
  amountMinor: number;
  readOnly?: boolean;
  /** Zwraca `true` po udanym zapisie. */
  onSave: (amountMinor: number) => Promise<boolean>;
}

function toText(amountMinor: number): string {
  return amountMinor === 0 ? '' : formatAmountInput(amountMinor);
}

function errorMessage(error: CellError): string {
  if (error === 'failed') {
    return budgetTexts.commandError;
  }
  if (error === 'negative') {
    return texts.validation.invalidAmount;
  }
  return amountErrorMessage(error);
}

/** Komórka siatki planu (D18): zapis przy blur albo Enter, puste = 0, Escape przywraca. */
export function PlanCell({
  label,
  amountMinor,
  readOnly = false,
  onSave,
}: PlanCellProps): JSX.Element {
  const savedText = toText(amountMinor);
  const [text, setText] = useState(savedText);
  const [error, setError] = useState<CellError | null>(null);
  const focusedRef = useRef(false);
  const busyRef = useRef(false);
  const lastCommittedRef = useRef<string | null>(null);
  const skipBlurRef = useRef(false);
  const errorId = useId();

  useEffect(() => {
    lastCommittedRef.current = null;
    if (!focusedRef.current) {
      setText(savedText);
    }
  }, [savedText]);

  async function commit(): Promise<void> {
    if (busyRef.current || readOnly) {
      return;
    }
    const current = text.trim();
    if (current === savedText || current === lastCommittedRef.current) {
      setError(null);
      return;
    }

    let value = 0;
    if (current !== '') {
      const parsed = parseAmountInput(current);
      if (!parsed.ok) {
        setError(parsed.error);
        return;
      }
      if (parsed.value < 0) {
        setError('negative');
        return;
      }
      value = parsed.value;
    }

    busyRef.current = true;
    try {
      const saved = await onSave(value);
      if (saved) {
        lastCommittedRef.current = current;
        setError(null);
      } else {
        setError('failed');
      }
    } catch {
      setError('failed');
    } finally {
      busyRef.current = false;
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === 'Enter') {
      event.preventDefault();
      void commit();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setText(savedText);
      setError(null);
      skipBlurRef.current = true;
      event.currentTarget.blur();
    }
  }

  return (
    <div className="plan-cell">
      <input
        type="text"
        inputMode="decimal"
        className="plan-input"
        style={{
          width: `max(var(--plan-input-width, 6.5rem), calc(${text.length}ch + var(--plan-input-extra, 2ch)))`,
        }}
        aria-label={label}
        value={text}
        readOnly={readOnly}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? errorId : undefined}
        onFocus={() => {
          focusedRef.current = true;
        }}
        onChange={(event) => {
          setText(event.target.value);
          setError(null);
        }}
        onKeyDown={handleKeyDown}
        onBlur={() => {
          focusedRef.current = false;
          if (skipBlurRef.current) {
            skipBlurRef.current = false;
            return;
          }
          void commit();
        }}
      />
      {error ? (
        <p id={errorId} className="field-error plan-cell-error" role="alert">
          {errorMessage(error)}
        </p>
      ) : null}
    </div>
  );
}
