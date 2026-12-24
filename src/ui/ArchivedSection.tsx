import { useId, useRef, useState, type JSX } from 'react';
import type { AssetClass, Holding } from '../domain';
import { DeletionSlot } from './DeletePanel';
import { IconButton } from './IconButton';
import { itemLabel, texts } from './texts';
import type { Deletion, DeletionTarget } from './useDeletion';

interface ArchivedSectionProps {
  archivedClasses: AssetClass[];
  archivedHoldings: Holding[];
  classNamesById: ReadonlyMap<string, string>;
  onRestoreClass: (id: string) => Promise<void>;
  onRestoreHolding: (id: string) => Promise<void>;
  deletion: Deletion;
  classDeletionTarget: (assetClass: AssetClass) => DeletionTarget;
  holdingDeletionTarget: (holding: Holding) => DeletionTarget;
}

export function ArchivedSection({
  archivedClasses,
  archivedHoldings,
  classNamesById,
  onRestoreClass,
  onRestoreHolding,
  deletion,
  classDeletionTarget,
  holdingDeletionTarget,
}: ArchivedSectionProps): JSX.Element {
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const focusHeading = (): void => headingRef.current?.focus();
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const isEmpty = archivedClasses.length === 0 && archivedHoldings.length === 0;

  async function handleRestoreClass(id: string): Promise<void> {
    setFailedKey(null);
    try {
      await onRestoreClass(id);
    } catch {
      setFailedKey(`class:${id}`);
    }
  }

  async function handleRestoreHolding(id: string): Promise<void> {
    setFailedKey(null);
    try {
      await onRestoreHolding(id);
    } catch {
      setFailedKey(`holding:${id}`);
    }
  }

  return (
    <section className="archived-section" aria-labelledby={headingId}>
      <h3 id={headingId} ref={headingRef} tabIndex={-1} className="archived-title">
        {texts.archivedSectionTitle}
      </h3>

      {isEmpty ? (
        <p className="empty-hint">{texts.emptyArchived}</p>
      ) : (
        <div className="archived-groups">
          {archivedClasses.length > 0 ? (
            <div className="archived-group">
              <h4 className="archived-subtitle">{texts.archivedClassesTitle}</h4>
              <ul className="archived-list">
                {archivedClasses.map((assetClass) => {
                  const target = classDeletionTarget(assetClass);
                  return (
                    <li key={assetClass.id} className="archived-item">
                      <div className="class-title-group">
                        <span
                          className="color-dot"
                          style={{ backgroundColor: assetClass.color }}
                          aria-hidden="true"
                        />
                        <span className="archived-name">{assetClass.name}</span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        aria-label={itemLabel('restore', 'class', assetClass.name)}
                        onClick={() => {
                          void handleRestoreClass(assetClass.id);
                        }}
                      >
                        {texts.restoreButton}
                      </button>
                      <IconButton
                        icon="delete"
                        danger
                        title={texts.deleteButton}
                        label={itemLabel('delete', 'class', assetClass.name)}
                        onClick={(event) => void deletion.start(target, event.currentTarget)}
                      />
                      <DeletionSlot deletion={deletion} target={target} onRemoved={focusHeading} />
                      {failedKey === `class:${assetClass.id}` ? (
                        <p className="field-error archived-item-error" role="alert">
                          {texts.commandError}
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}

          {archivedHoldings.length > 0 ? (
            <div className="archived-group">
              <h4 className="archived-subtitle">{texts.archivedHoldingsTitle}</h4>
              <ul className="archived-list">
                {archivedHoldings.map((holding) => {
                  const className = classNamesById.get(holding.assetClassId);
                  const target = holdingDeletionTarget(holding);
                  return (
                    <li key={holding.id} className="archived-item">
                      <div className="holding-info">
                        <span className="archived-name">{holding.name}</span>
                        {className ? <span className="class-badge">{className}</span> : null}
                        {holding.note ? <span className="holding-note">{holding.note}</span> : null}
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        aria-label={itemLabel('restore', 'holding', holding.name)}
                        onClick={() => {
                          void handleRestoreHolding(holding.id);
                        }}
                      >
                        {texts.restoreButton}
                      </button>
                      <IconButton
                        icon="delete"
                        danger
                        title={texts.deleteButton}
                        label={itemLabel('delete', 'holding', holding.name)}
                        onClick={(event) => void deletion.start(target, event.currentTarget)}
                      />
                      <DeletionSlot deletion={deletion} target={target} onRemoved={focusHeading} />
                      {failedKey === `holding:${holding.id}` ? (
                        <p className="field-error archived-item-error" role="alert">
                          {texts.commandError}
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
