import { useEffect, useId, useRef, useState, type JSX } from 'react';
import {
  BASE_CURRENCY,
  err,
  formatIsoDate,
  formatMoney,
  type Holding,
  type Valuation,
} from '../domain';
import type { CommandResult } from '../app';
import { HoldingForm } from './HoldingForm';
import {
  contributionsText,
  holdingValuationsLabel,
  itemLabel,
  texts,
  valuationDateText,
} from './texts';
import { ValuationsPanel } from './ValuationsPanel';

interface HoldingItemProps {
  holding: Holding;
  latest?: Valuation;
  /** Wpłaty z budżetu na pozycję (D20). */
  contributionMinor?: number;
  onUpdate: (
    id: string,
    input: { assetClassId: string; name: string; note?: string },
  ) => Promise<CommandResult<Holding>>;
  onArchive: (id: string) => Promise<void>;
}

export function HoldingItem({
  holding,
  latest,
  contributionMinor,
  onUpdate,
  onArchive,
}: HoldingItemProps): JSX.Element {
  const [isEditing, setIsEditing] = useState(false);
  const [isValuationsOpen, setIsValuationsOpen] = useState(false);
  const [commandFailed, setCommandFailed] = useState(false);
  const panelId = useId();
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const shouldFocusEditRef = useRef(false);

  useEffect(() => {
    if (!isEditing && shouldFocusEditRef.current) {
      shouldFocusEditRef.current = false;
      editButtonRef.current?.focus();
    }
  }, [isEditing]);

  function handleCancel(): void {
    setCommandFailed(false);
    shouldFocusEditRef.current = true;
    setIsEditing(false);
  }

  async function handleSave(input: {
    name: string;
    note?: string;
  }): Promise<CommandResult<Holding>> {
    setCommandFailed(false);
    try {
      const result = await onUpdate(holding.id, {
        assetClassId: holding.assetClassId,
        name: input.name,
        note: input.note,
      });
      if (result.ok) {
        shouldFocusEditRef.current = true;
        setIsEditing(false);
      }
      return result;
    } catch {
      setCommandFailed(true);
      return err([]);
    }
  }

  async function handleArchive(): Promise<void> {
    setCommandFailed(false);
    try {
      await onArchive(holding.id);
    } catch {
      setCommandFailed(true);
    }
  }

  return (
    <li className="holding-item">
      {isEditing ? (
        <HoldingForm
          initialName={holding.name}
          initialNote={holding.note ?? ''}
          submitLabel={texts.saveButton}
          autoFocusName
          onSubmit={handleSave}
          onCancel={handleCancel}
        />
      ) : (
        <div className="holding-row">
          <div className="holding-info">
            <span className="holding-name">{holding.name}</span>
            {holding.note ? <span className="holding-note">{holding.note}</span> : null}
          </div>
          <div className="holding-valuation">
            {latest ? (
              <>
                <span
                  className={
                    latest.amountMinor < 0 ? 'holding-value value-negative' : 'holding-value'
                  }
                >
                  {formatMoney(latest.amountMinor, latest.currency)}
                </span>
                <span className="holding-valuation-date">
                  {valuationDateText(formatIsoDate(latest.date))}
                </span>
              </>
            ) : (
              <span className="holding-no-valuation">{texts.noValuation}</span>
            )}
            {contributionMinor !== undefined && contributionMinor > 0 ? (
              <span className="capital-contributions">
                {contributionsText(formatMoney(contributionMinor, BASE_CURRENCY))}
              </span>
            ) : null}
          </div>
          <div className="action-group">
            <button
              type="button"
              className="btn btn-ghost"
              aria-expanded={isValuationsOpen}
              aria-controls={panelId}
              aria-label={holdingValuationsLabel(holding.name)}
              onClick={() => setIsValuationsOpen((open) => !open)}
            >
              {texts.valuationsButton}
            </button>
            <button
              ref={editButtonRef}
              type="button"
              className="btn btn-ghost"
              aria-label={itemLabel('edit', 'holding', holding.name)}
              onClick={() => {
                setCommandFailed(false);
                setIsEditing(true);
              }}
            >
              {texts.editButton}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-danger"
              aria-label={itemLabel('archive', 'holding', holding.name)}
              onClick={() => {
                void handleArchive();
              }}
            >
              {texts.archiveButton}
            </button>
          </div>
        </div>
      )}
      {commandFailed ? (
        <p className="field-error" role="alert">
          {texts.commandError}
        </p>
      ) : null}
      {isValuationsOpen ? <ValuationsPanel holding={holding} panelId={panelId} /> : null}
    </li>
  );
}
