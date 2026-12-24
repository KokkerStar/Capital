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
import { DeletionSlot } from './DeletePanel';
import { HoldingForm } from './HoldingForm';
import { IconButton } from './IconButton';
import {
  contributionsText,
  holdingValuationsLabel,
  itemLabel,
  texts,
  valuationDateText,
} from './texts';
import type { Deletion, DeletionTarget } from './useDeletion';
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
  deletion: Deletion;
  deletionTarget: DeletionTarget;
  onRemoved: () => void;
}

export function HoldingItem({
  holding,
  latest,
  contributionMinor,
  onUpdate,
  onArchive,
  deletion,
  deletionTarget,
  onRemoved,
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
            <IconButton
              ref={editButtonRef}
              icon="edit"
              title={texts.editButton}
              label={itemLabel('edit', 'holding', holding.name)}
              onClick={() => {
                setCommandFailed(false);
                setIsEditing(true);
              }}
            />
            <IconButton
              icon="archive"
              title={texts.archiveButton}
              label={itemLabel('archive', 'holding', holding.name)}
              onClick={() => {
                void handleArchive();
              }}
            />
            <IconButton
              icon="delete"
              danger
              title={texts.deleteButton}
              label={itemLabel('delete', 'holding', holding.name)}
              onClick={(event) => void deletion.start(deletionTarget, event.currentTarget)}
            />
          </div>
          <DeletionSlot
            deletion={deletion}
            target={deletionTarget}
            onRemoved={onRemoved}
            onArchive={() => onArchive(holding.id)}
          />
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
