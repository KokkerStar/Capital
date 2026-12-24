import { useEffect, useId, useRef, useState, type JSX } from 'react';
import { texts } from './texts';
import type { Deletion, DeletionTarget } from './useDeletion';

export interface DeletePanelProps {
  /** Pytanie albo powód blokady. */
  question: string;
  blocked: boolean;
  onConfirm: () => Promise<void>;
  /** Tylko dla zablokowanego, aktywnego elementu. */
  onArchive?: () => Promise<void>;
  onClose: () => void;
}

/** Potwierdzenie usunięcia w miejscu (D28); fokus startuje na bezpiecznym przycisku. */
export function DeletePanel({
  question,
  blocked,
  onConfirm,
  onArchive,
  onClose,
}: DeletePanelProps): JSX.Element {
  const [busy, setBusy] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const questionId = useId();

  useEffect(() => {
    closeRef.current?.focus();
  }, [blocked]);

  function run(action: () => Promise<void>): void {
    setBusy(true);
    void action().finally(() => setBusy(false));
  }

  return (
    <div
      className="delete-panel"
      role="group"
      aria-labelledby={questionId}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !busy) {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <p id={questionId}>{question}</p>
      <div className="delete-panel-actions">
        {!blocked ? (
          <button
            type="button"
            className="btn btn-danger-solid"
            disabled={busy}
            onClick={() => run(onConfirm)}
          >
            {texts.confirmDeleteButton}
          </button>
        ) : onArchive ? (
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => run(onArchive)}
          >
            {texts.archiveButton}
          </button>
        ) : null}
        <button
          ref={closeRef}
          type="button"
          className="btn btn-secondary"
          disabled={busy}
          onClick={onClose}
        >
          {blocked && !onArchive ? texts.closeButton : texts.cancelButton}
        </button>
      </div>
    </div>
  );
}

/** Panel i komunikat błędu dla jednego wiersza; nic, gdy panel dotyczy innego elementu. */
export function DeletionSlot({
  deletion,
  target,
  onRemoved,
  onArchive,
}: {
  deletion: Deletion;
  target: DeletionTarget;
  onRemoved: () => void;
  onArchive?: () => Promise<unknown>;
}): JSX.Element | null {
  if (deletion.errorKey === target.key) {
    return (
      <p className="field-error command-error" role="alert">
        {texts.commandError}
      </p>
    );
  }
  if (deletion.openKey !== target.key || !deletion.panel) {
    return null;
  }
  return (
    <DeletePanel
      question={deletion.panel.text}
      blocked={deletion.panel.blocked}
      onConfirm={() => deletion.confirm(target, onRemoved)}
      onArchive={onArchive ? () => deletion.replace(target, onArchive, onRemoved) : undefined}
      onClose={deletion.close}
    />
  );
}
