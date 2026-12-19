import { useEffect, useId, useRef, useState, type JSX } from 'react';
import type { AssetClass, AssetClassInput, Holding } from '../domain';
import type { CommandResult } from '../app';
import { AssetClassForm } from './AssetClassForm';
import { HoldingForm } from './HoldingForm';
import { HoldingItem } from './HoldingItem';
import { itemLabel, texts } from './texts';

interface AssetClassItemProps {
  assetClass: AssetClass;
  holdings: Holding[];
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
  onUpdateClass,
  onArchiveClass,
  onCreateHolding,
  onUpdateHolding,
  onArchiveHolding,
}: AssetClassItemProps): JSX.Element {
  const [isEditing, setIsEditing] = useState(false);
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
    shouldFocusEditRef.current = true;
    setIsEditing(false);
  }

  async function handleSave(input: AssetClassInput): Promise<CommandResult<AssetClass>> {
    const result = await onUpdateClass(assetClass.id, input);
    if (result.ok) {
      shouldFocusEditRef.current = true;
      setIsEditing(false);
    }
    return result;
  }

  return (
    <section className="class-card" aria-labelledby={headingId}>
      {isEditing ? (
        <div className="class-card-edit">
          <h2 id={headingId} className="sr-only">
            {assetClass.name}
          </h2>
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
            <h2 id={headingId}>{assetClass.name}</h2>
          </div>
          <div className="action-group">
            <button
              ref={editButtonRef}
              type="button"
              className="btn btn-ghost"
              aria-label={itemLabel('edit', 'class', assetClass.name)}
              onClick={() => setIsEditing(true)}
            >
              {texts.editButton}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-danger"
              aria-label={itemLabel('archive', 'class', assetClass.name)}
              onClick={() => {
                void onArchiveClass(assetClass.id);
              }}
            >
              {texts.archiveButton}
            </button>
          </div>
        </div>
      )}

      <div className="class-card-body">
        {holdings.length === 0 ? (
          <p className="empty-hint">{texts.emptyHoldings}</p>
        ) : (
          <ul className="holdings-list">
            {holdings.map((holding) => (
              <HoldingItem
                key={holding.id}
                holding={holding}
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
            onSubmit={(input) =>
              onCreateHolding({
                assetClassId: assetClass.id,
                name: input.name,
                note: input.note,
              })
            }
          />
        </div>
      </div>
    </section>
  );
}
