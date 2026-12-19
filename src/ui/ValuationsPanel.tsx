import { useEffect, useMemo, useRef, useState, type JSX } from 'react';
import {
  compareIsoDate,
  formatAmountInput,
  formatIsoDate,
  formatMoney,
  type Holding,
  type Valuation,
} from '../domain';
import {
  useCapitalService,
  useToday,
  useValuations,
  type CommandResult,
  type ValuationDraft,
} from '../app';
import { ValuationForm } from './ValuationForm';
import { texts, valuationActionLabel } from './texts';

export interface ValuationsPanelProps {
  holding: Holding;
  panelId: string;
}

type ButtonFocusTarget = { type: 'edit' | 'delete'; id: string };

export function ValuationsPanel({ holding, panelId }: ValuationsPanelProps): JSX.Element {
  const service = useCapitalService();
  const today = useToday();
  const valuations = useValuations({ holdingId: holding.id });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [panelError, setPanelError] = useState<string | null>(null);

  const newAmountInputRef = useRef<HTMLInputElement>(null);
  const historyHeadingRef = useRef<HTMLHeadingElement>(null);
  const editButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const deleteButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const focusButtonRef = useRef<ButtonFocusTarget | null>(null);
  const pendingDeleteIdRef = useRef<string | null>(null);

  const sortedValuations = useMemo<Valuation[]>(() => {
    if (!valuations) {
      return [];
    }
    return [...valuations].reverse().sort((a, b) => {
      const dateCmp = compareIsoDate(b.date, a.date);
      if (dateCmp !== 0) {
        return dateCmp;
      }
      if (b.createdAt > a.createdAt) {
        return 1;
      }
      if (b.createdAt < a.createdAt) {
        return -1;
      }
      return 0;
    });
  }, [valuations]);

  useEffect(() => {
    const target = focusButtonRef.current;
    if (!target) {
      return;
    }
    if (target.type === 'edit' && editingId === null) {
      focusButtonRef.current = null;
      editButtonRefs.current.get(target.id)?.focus();
    } else if (target.type === 'delete' && confirmingId === null) {
      focusButtonRef.current = null;
      deleteButtonRefs.current.get(target.id)?.focus();
    }
  }, [editingId, confirmingId, sortedValuations]);

  useEffect(() => {
    const deletedId = pendingDeleteIdRef.current;
    if (!deletedId || valuations === undefined) {
      return;
    }
    if (valuations.some((v) => v.id === deletedId)) {
      return;
    }
    pendingDeleteIdRef.current = null;
    if (sortedValuations.length === 0) {
      newAmountInputRef.current?.focus();
    } else {
      historyHeadingRef.current?.focus();
    }
  }, [valuations, sortedValuations.length]);

  async function handleAdd(draft: ValuationDraft): Promise<CommandResult<Valuation>> {
    setPanelError(null);
    return service.addValuation(holding.id, draft);
  }

  async function handleUpdate(
    id: string,
    draft: ValuationDraft,
  ): Promise<CommandResult<Valuation>> {
    setPanelError(null);
    const result = await service.updateValuation(id, draft);
    if (result.ok) {
      focusButtonRef.current = { type: 'edit', id };
      setEditingId(null);
    }
    return result;
  }

  function handleCancelEdit(id: string): void {
    focusButtonRef.current = { type: 'edit', id };
    setEditingId(null);
  }

  function handleCancelDelete(id: string): void {
    focusButtonRef.current = { type: 'delete', id };
    setConfirmingId(null);
    setPanelError(null);
  }

  async function handleConfirmDelete(id: string): Promise<void> {
    if (deletingId) {
      return;
    }
    setDeletingId(id);
    setPanelError(null);
    try {
      await service.deleteValuation(id);
      pendingDeleteIdRef.current = id;
      setConfirmingId(null);
    } catch {
      setPanelError(texts.commandError);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div id={panelId} className="valuations-panel">
      <ValuationForm
        legend={texts.newValuationTitle}
        initialDate={today}
        maxDate={today}
        submitLabel={texts.saveValuationButton}
        resetOnSuccess
        amountInputRef={newAmountInputRef}
        onSubmit={handleAdd}
      />

      {panelError ? (
        <p className="form-alert" role="alert">
          {panelError}
        </p>
      ) : null}

      <div className="valuations-history">
        <h3 ref={historyHeadingRef} tabIndex={-1} className="valuations-history-title">
          {texts.valuationsHistoryTitle}
        </h3>

        {valuations === undefined ? (
          <p className="empty-hint" role="status">
            {texts.loading}
          </p>
        ) : sortedValuations.length === 0 ? (
          <p className="empty-hint">{texts.emptyValuations}</p>
        ) : (
          <ul className="valuations-list">
            {sortedValuations.map((valuation) => {
              const formattedDate = formatIsoDate(valuation.date);
              const isEditing = editingId === valuation.id;
              const isConfirming = confirmingId === valuation.id;
              const isDeleting = deletingId === valuation.id;

              return (
                <li key={valuation.id} className="valuation-item">
                  {isEditing ? (
                    <ValuationForm
                      initialAmount={formatAmountInput(valuation.amountMinor)}
                      initialDate={valuation.date}
                      maxDate={today}
                      submitLabel={texts.saveButton}
                      autoFocusAmount
                      onSubmit={(draft) => handleUpdate(valuation.id, draft)}
                      onCancel={() => handleCancelEdit(valuation.id)}
                    />
                  ) : (
                    <div className="valuation-row">
                      <div className="valuation-info">
                        <span className="valuation-date">{formattedDate}</span>
                        <span
                          className={
                            valuation.amountMinor < 0
                              ? 'valuation-amount value-negative'
                              : 'valuation-amount'
                          }
                        >
                          {formatMoney(valuation.amountMinor, valuation.currency)}
                        </span>
                      </div>
                      <div className="action-group">
                        {isConfirming ? (
                          <>
                            <button
                              type="button"
                              className="btn btn-danger-solid"
                              disabled={isDeleting}
                              onClick={() => {
                                void handleConfirmDelete(valuation.id);
                              }}
                            >
                              {texts.confirmDeleteButton}
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              disabled={isDeleting}
                              onClick={() => handleCancelDelete(valuation.id)}
                            >
                              {texts.cancelButton}
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              ref={(el) => {
                                if (el) {
                                  editButtonRefs.current.set(valuation.id, el);
                                } else {
                                  editButtonRefs.current.delete(valuation.id);
                                }
                              }}
                              type="button"
                              className="btn btn-ghost"
                              aria-label={valuationActionLabel('edit', formattedDate)}
                              onClick={() => {
                                setConfirmingId(null);
                                setPanelError(null);
                                setEditingId(valuation.id);
                              }}
                            >
                              {texts.editButton}
                            </button>
                            <button
                              ref={(el) => {
                                if (el) {
                                  deleteButtonRefs.current.set(valuation.id, el);
                                } else {
                                  deleteButtonRefs.current.delete(valuation.id);
                                }
                              }}
                              type="button"
                              className="btn btn-ghost btn-danger"
                              aria-label={valuationActionLabel('delete', formattedDate)}
                              onClick={() => {
                                setEditingId(null);
                                setPanelError(null);
                                setConfirmingId(valuation.id);
                              }}
                            >
                              {texts.deleteButton}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
