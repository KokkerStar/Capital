import { useEffect, useId, useRef, useState, type JSX } from 'react';
import {
  BASE_CURRENCY,
  err,
  formatMoney,
  type AssetClass,
  type AssetClassInput,
  type Holding,
  type Valuation,
} from '../domain';
import type { CommandResult } from '../app';
import { AssetClassForm } from './AssetClassForm';
import { HoldingForm } from './HoldingForm';
import { HoldingItem } from './HoldingItem';
import { contributionsText, itemLabel, texts } from './texts';

interface AssetClassItemProps {
  assetClass: AssetClass;
  holdings: Holding[];
  latestByHolding: ReadonlyMap<string, Valuation>;
  /** Wpłaty z budżetu na klasę (D20). */
  contributionMinor?: number;
  contributionsByHolding?: ReadonlyMap<string, number>;
  onUpdateClass: (id: string, input: AssetClassInput) => Promise<CommandResult<AssetClass>>;
  onArchiveClass: (id: string) => Promise<void>;
  onCreateHolding: (input: {
    assetClassId: string;
    name: string;
    note?: string;
  }) => Promise<CommandResult<Holding>>;
  onUpdateHolding: (
    id: string,
    input: { assetClassId: string; name: string; note?: string },
  ) => Promise<CommandResult<Holding>>;
  onArchiveHolding: (id: string) => Promise<void>;
}

export function AssetClassItem({
  assetClass,
  holdings,
  latestByHolding,
  contributionMinor,
  contributionsByHolding,
  onUpdateClass,
  onArchiveClass,
  onCreateHolding,
  onUpdateHolding,
  onArchiveHolding,
}: AssetClassItemProps): JSX.Element {
  const [isEditing, setIsEditing] = useState(false);
  const [commandFailed, setCommandFailed] = useState(false);
  const headingId = useId();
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

  async function handleSave(input: AssetClassInput): Promise<CommandResult<AssetClass>> {
    setCommandFailed(false);
    try {
      const result = await onUpdateClass(assetClass.id, input);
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
      await onArchiveClass(assetClass.id);
    } catch {
      setCommandFailed(true);
    }
  }

  async function handleCreateHolding(input: {
    name: string;
    note?: string;
  }): Promise<CommandResult<Holding>> {
    setCommandFailed(false);
    try {
      return await onCreateHolding({
        assetClassId: assetClass.id,
        name: input.name,
        note: input.note,
      });
    } catch {
      setCommandFailed(true);
      return err([]);
    }
  }

  return (
    <section className="class-card" aria-labelledby={headingId}>
      {isEditing ? (
        <div className="class-card-edit">
          <h3 id={headingId} className="sr-only">
            {assetClass.name}
          </h3>
          <AssetClassForm
            initialName={assetClass.name}
            initialColor={assetClass.color}
            submitLabel={texts.saveButton}
            autoFocusName
            onSubmit={handleSave}
            onCancel={handleCancel}
          />
        </div>
      ) : (
        <div className="class-card-header">
          <div className="class-title-group">
            <span
              className="color-dot"
              style={{ backgroundColor: assetClass.color }}
              aria-hidden="true"
            />
            <h3 id={headingId}>{assetClass.name}</h3>
          </div>
          <div className="action-group">
            <button
              ref={editButtonRef}
              type="button"
              className="btn btn-ghost"
              aria-label={itemLabel('edit', 'class', assetClass.name)}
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
              aria-label={itemLabel('archive', 'class', assetClass.name)}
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
        <p className="field-error command-error" role="alert">
          {texts.commandError}
        </p>
      ) : null}

      <div className="class-card-body">
        {contributionMinor !== undefined && contributionMinor > 0 ? (
          <p className="capital-contributions">
            {contributionsText(formatMoney(contributionMinor, BASE_CURRENCY))}
          </p>
        ) : null}
        {holdings.length === 0 ? (
          <p className="empty-hint">{texts.emptyHoldings}</p>
        ) : (
          <ul className="holdings-list">
            {holdings.map((holding) => (
              <HoldingItem
                key={holding.id}
                holding={holding}
                latest={latestByHolding.get(holding.id)}
                contributionMinor={contributionsByHolding?.get(holding.id)}
                onUpdate={onUpdateHolding}
                onArchive={onArchiveHolding}
              />
            ))}
          </ul>
        )}

        <div className="add-holding-wrapper">
          <HoldingForm
            legend={texts.addHoldingTitle}
            submitLabel={texts.addHoldingButton}
            resetOnSuccess
            onSubmit={handleCreateHolding}
          />
        </div>
      </div>
    </section>
  );
}
