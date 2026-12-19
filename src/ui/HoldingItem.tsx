import { useEffect, useRef, useState, type JSX } from 'react';
import type { Holding } from '../domain';
import type { CommandResult } from '../app';
import { HoldingForm } from './HoldingForm';
import { itemLabel, texts } from './texts';

interface HoldingItemProps {
  holding: Holding;
  onUpdate: (
    id: string,
    input: { assetClassId: string; name: string; note?: string },
  ) => Promise<CommandResult<Holding>>;
  onArchive: (id: string) => Promise<void>;
}

export function HoldingItem({ holding, onUpdate, onArchive }: HoldingItemProps): JSX.Element {
  const [isEditing, setIsEditing] = useState(false);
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

  async function handleSave(input: {
    name: string;
    note?: string;
  }): Promise<CommandResult<Holding>> {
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
          <div className="action-group">
            <button
              ref={editButtonRef}
              type="button"
              className="btn btn-ghost"
              aria-label={itemLabel('edit', 'holding', holding.name)}
              onClick={() => setIsEditing(true)}
            >
              {texts.editButton}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-danger"
              aria-label={itemLabel('archive', 'holding', holding.name)}
              onClick={() => {
                void onArchive(holding.id);
              }}
            >
              {texts.archiveButton}
            </button>
          </div>
        </div>
      )}
    </li>
  );
}
