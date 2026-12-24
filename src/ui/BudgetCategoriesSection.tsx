import { useId, useLayoutEffect, useRef, useState, type FormEvent, type JSX } from 'react';
import { useAssetClasses, useBudgetCategories, useCapitalService, useHoldings } from '../app';
import {
  categoryLink,
  type AssetClass,
  type BudgetCategory,
  type BudgetKind,
  type BudgetValidationCode,
  type Holding,
} from '../domain';
import { linkLabel, linkOptions, linkToValue, valueToLink } from './capitalLinkData';
import { DeletionSlot } from './DeletePanel';
import { categoryDeletion } from './deletionTargets';
import { IconButton } from './IconButton';
import { useDeletion, type Deletion } from './useDeletion';
import { budgetActionLabel, budgetTexts, budgetValidationMessage, texts } from './texts';

interface CapitalTargets {
  assetClasses: readonly AssetClass[];
  holdings: readonly Holding[];
}

function linkText(category: BudgetCategory, targets: CapitalTargets): string {
  const label = linkLabel(categoryLink(category), targets.assetClasses, targets.holdings);
  return label ? `${budgetTexts.linkPrefix} ${label}` : budgetTexts.linkNone;
}

function LinkForm({
  category,
  targets,
  onDone,
}: {
  category: BudgetCategory;
  targets: CapitalTargets;
  onDone: () => void;
}): JSX.Element {
  const service = useCapitalService();
  const current = categoryLink(category);
  const [value, setValue] = useState(linkToValue(current));
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const selectId = useId();
  const errorId = useId();
  const options = linkOptions({ ...targets, current });
  const classOptions = options.filter((o) => o.group === 'classes');
  const holdingOptions = options.filter((o) => o.group === 'holdings');

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (submitting) {
      return;
    }
    setSubmitting(true);
    try {
      const result = await service.setBudgetCategoryLink(category.id, valueToLink(value));
      if (result.ok) {
        onDone();
      } else {
        setError(budgetTexts.linkError);
      }
    } catch {
      setError(budgetTexts.commandError);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      className="inline-form budget-name-form"
      onSubmit={(event) => void handleSubmit(event)}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onDone();
        }
      }}
      noValidate
    >
      <div className="form-row">
        <div className="field field-grow">
          <label htmlFor={selectId}>{budgetTexts.linkLabel}</label>
          <select
            id={selectId}
            value={value}
            autoFocus
            onChange={(event) => {
              setValue(event.target.value);
              setError(null);
            }}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={error ? errorId : undefined}
          >
            <option value="">{budgetTexts.linkNoneOption}</option>
            {classOptions.length > 0 ? (
              <optgroup label={budgetTexts.linkClassesGroup}>
                {classOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </optgroup>
            ) : null}
            {holdingOptions.length > 0 ? (
              <optgroup label={budgetTexts.linkHoldingsGroup}>
                {holdingOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </optgroup>
            ) : null}
          </select>
          {error ? (
            <p id={errorId} className="field-error">
              {error}
            </p>
          ) : null}
        </div>
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {texts.saveButton}
          </button>
          <button type="button" className="btn btn-secondary" onClick={onDone}>
            {texts.cancelButton}
          </button>
        </div>
      </div>
    </form>
  );
}

const KINDS: readonly BudgetKind[] = ['income', 'expense', 'savings'];

function firstNameError(
  issues: ReadonlyArray<{ field: string; code: BudgetValidationCode }>,
): BudgetValidationCode | undefined {
  return issues.find((issue) => issue.field === 'name')?.code ?? issues[0]?.code;
}

function NameForm({
  label,
  submitLabel,
  initialName = '',
  autoFocus = false,
  resetOnSuccess = false,
  onSubmit,
  onCancel,
}: {
  label: string;
  submitLabel: string;
  initialName?: string;
  autoFocus?: boolean;
  resetOnSuccess?: boolean;
  onSubmit: (name: string) => Promise<BudgetValidationCode | 'failed' | null>;
  onCancel?: () => void;
}): JSX.Element {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<BudgetValidationCode | 'failed' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const inputId = useId();
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (submitting) {
      return;
    }
    setSubmitting(true);
    try {
      const result = await onSubmit(name);
      setError(result);
      if (result !== null) {
        inputRef.current?.focus();
      } else if (resetOnSuccess) {
        setName('');
        inputRef.current?.focus();
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      className="inline-form budget-name-form"
      onSubmit={(event) => void handleSubmit(event)}
      onKeyDown={(event) => {
        if (onCancel && event.key === 'Escape') {
          event.preventDefault();
          onCancel();
        }
      }}
      noValidate
    >
      <div className="form-row">
        <div className="field field-grow">
          <label htmlFor={inputId}>{label}</label>
          <input
            ref={inputRef}
            id={inputId}
            type="text"
            value={name}
            autoFocus={autoFocus}
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={error ? errorId : undefined}
          />
          {error ? (
            <p id={errorId} className="field-error">
              {error === 'failed' ? budgetTexts.commandError : budgetValidationMessage(error)}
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
    </form>
  );
}

function CategoryRow({
  category,
  isFirst,
  isLast,
  targets,
  deletion,
  focusHeading,
}: {
  category: BudgetCategory;
  deletion: Deletion;
  focusHeading: () => void;
  isFirst: boolean;
  isLast: boolean;
  /** Tylko dla kategorii oszczędności: cele powiązania z kapitałem (D20). */
  targets?: CapitalTargets;
}): JSX.Element {
  const service = useCapitalService();
  const [editing, setEditing] = useState(false);
  const [linking, setLinking] = useState(false);
  const [failed, setFailed] = useState(false);
  const upRef = useRef<HTMLButtonElement>(null);
  const downRef = useRef<HTMLButtonElement>(null);
  const movedRef = useRef<'up' | 'down' | null>(null);
  const target = categoryDeletion(service, category);

  // Przestawienie wiersza w DOM gubi fokus; na skraju listy przechodzi na drugą strzałkę (D27).
  useLayoutEffect(() => {
    const moved = movedRef.current;
    if (moved === null) {
      return;
    }
    movedRef.current = null;
    const [used, other] = moved === 'up' ? [upRef, downRef] : [downRef, upRef];
    (used.current?.disabled ? other : used).current?.focus();
  }, [category.order]);

  async function move(direction: 'up' | 'down'): Promise<void> {
    movedRef.current = direction;
    await service.moveBudgetCategory(category.id, direction);
  }

  async function run(action: () => Promise<unknown>): Promise<void> {
    setFailed(false);
    try {
      await action();
    } catch {
      movedRef.current = null;
      setFailed(true);
    }
  }

  if (editing) {
    return (
      <li className="budget-category-item">
        <NameForm
          label={budgetTexts.categoryNameLabel}
          submitLabel={texts.saveButton}
          initialName={category.name}
          autoFocus
          onCancel={() => setEditing(false)}
          onSubmit={async (name) => {
            try {
              const result = await service.renameBudgetCategory(category.id, name);
              if (!result.ok) {
                return firstNameError(result.error) ?? 'failed';
              }
              setEditing(false);
              return null;
            } catch {
              return 'failed';
            }
          }}
        />
      </li>
    );
  }

  if (linking && targets) {
    return (
      <li className="budget-category-item">
        <span className="budget-category-name">{category.name}</span>
        <LinkForm category={category} targets={targets} onDone={() => setLinking(false)} />
      </li>
    );
  }

  return (
    <li className="budget-category-item">
      {targets ? (
        <span className="budget-category-label">
          <span className="budget-category-name">{category.name}</span>
          <button
            type="button"
            className="budget-link budget-link-btn"
            aria-label={`${budgetTexts.linkActionLabel}: ${category.name}`}
            title={budgetTexts.linkActionLabel}
            onClick={() => setLinking(true)}
          >
            {linkText(category, targets)}
          </button>
        </span>
      ) : (
        <span className="budget-category-name">{category.name}</span>
      )}
      <div className="action-group">
        <IconButton
          icon="edit"
          title={budgetTexts.renameButton}
          label={budgetActionLabel('rename', category.name)}
          onClick={() => setEditing(true)}
        />
        <IconButton
          ref={upRef}
          icon="up"
          title={budgetTexts.moveUpButton}
          label={budgetActionLabel('up', category.name)}
          disabled={isFirst}
          onClick={() => void run(() => move('up'))}
        />
        <IconButton
          ref={downRef}
          icon="down"
          title={budgetTexts.moveDownButton}
          label={budgetActionLabel('down', category.name)}
          disabled={isLast}
          onClick={() => void run(() => move('down'))}
        />
        <IconButton
          icon="archive"
          title={texts.archiveButton}
          label={budgetActionLabel('archive', category.name)}
          onClick={() => void run(() => service.setBudgetCategoryArchived(category.id, true))}
        />
        <IconButton
          icon="delete"
          danger
          title={texts.deleteButton}
          label={budgetActionLabel('delete', category.name)}
          onClick={(event) => void deletion.start(target, event.currentTarget)}
        />
      </div>
      <DeletionSlot
        deletion={deletion}
        target={target}
        onRemoved={focusHeading}
        onArchive={() => service.setBudgetCategoryArchived(category.id, true)}
      />
      {failed ? (
        <p className="field-error command-error" role="alert">
          {budgetTexts.commandError}
        </p>
      ) : null}
    </li>
  );
}

function KindSection({
  kind,
  categories,
  targets,
  deletion,
  focusHeading,
  headingRef,
}: {
  deletion: Deletion;
  focusHeading: () => void;
  headingRef: (element: HTMLHeadingElement | null) => void;
  kind: BudgetKind;
  categories: BudgetCategory[];
  targets: CapitalTargets;
}): JSX.Element {
  const service = useCapitalService();
  const headingId = useId();

  return (
    <section className="class-card budget-kind" aria-labelledby={headingId}>
      <h3 id={headingId} ref={headingRef} tabIndex={-1}>
        {budgetTexts.kindTitles[kind]}
      </h3>
      {categories.length === 0 ? (
        <p className="empty-hint">{budgetTexts.emptyKind}</p>
      ) : (
        <ul className="budget-category-list">
          {categories.map((category, index) => (
            <CategoryRow
              key={category.id}
              category={category}
              isFirst={index === 0}
              isLast={index === categories.length - 1}
              targets={kind === 'savings' ? targets : undefined}
              deletion={deletion}
              focusHeading={focusHeading}
            />
          ))}
        </ul>
      )}
      <NameForm
        label={budgetTexts.newCategoryLabel}
        submitLabel={budgetTexts.addButton}
        resetOnSuccess
        onSubmit={async (name) => {
          try {
            const result = await service.createBudgetCategory({ kind, name });
            return result.ok ? null : (firstNameError(result.error) ?? 'failed');
          } catch {
            return 'failed';
          }
        }}
      />
    </section>
  );
}

function ArchivedCategories({
  categories,
  targets,
  deletion,
  focusHeading,
}: {
  deletion: Deletion;
  focusHeading: (kind: BudgetKind) => void;
  categories: BudgetCategory[];
  targets: CapitalTargets;
}): JSX.Element | null {
  const service = useCapitalService();
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (categories.length === 0) {
    return null;
  }

  async function restore(category: BudgetCategory): Promise<void> {
    setErrors((prev) => ({ ...prev, [category.id]: '' }));
    let message = '';
    try {
      const result = await service.setBudgetCategoryArchived(category.id, false);
      if (!result.ok) {
        const code = firstNameError(result.error);
        message = code ? budgetValidationMessage(code) : budgetTexts.commandError;
      }
    } catch {
      message = budgetTexts.commandError;
    }
    setErrors((prev) => ({ ...prev, [category.id]: message }));
  }

  return (
    <details className="archived-section">
      <summary className="archived-title">
        {budgetTexts.archivedTitle} ({categories.length})
      </summary>
      <ul className="archived-list">
        {categories.map((category) => {
          const target = categoryDeletion(service, category);
          return (
            <li key={category.id} className="archived-item">
              <span className="archived-name">
                {category.name} · {budgetTexts.kindTitles[category.kind]}
                {category.kind === 'savings' ? (
                  <span className="budget-link">{linkText(category, targets)}</span>
                ) : null}
              </span>
              <button
                type="button"
                className="btn btn-secondary"
                aria-label={budgetActionLabel('restore', category.name)}
                onClick={() => void restore(category)}
              >
                {texts.restoreButton}
              </button>
              <IconButton
                icon="delete"
                danger
                title={texts.deleteButton}
                label={budgetActionLabel('delete', category.name)}
                onClick={(event) => void deletion.start(target, event.currentTarget)}
              />
              <DeletionSlot
                deletion={deletion}
                target={target}
                onRemoved={() => focusHeading(category.kind)}
              />
              {errors[category.id] ? (
                <p className="field-error archived-item-error" role="alert">
                  {errors[category.id]}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

export function BudgetCategoriesSection(): JSX.Element {
  const categories = useBudgetCategories({ includeArchived: true });
  const assetClasses = useAssetClasses({ includeArchived: true });
  const holdings = useHoldings({ includeArchived: true });
  const deletion = useDeletion();
  const headingsRef = useRef<Partial<Record<BudgetKind, HTMLHeadingElement | null>>>({});

  function focusHeading(kind: BudgetKind): void {
    headingsRef.current[kind]?.focus();
  }

  if (categories === undefined || assetClasses === undefined || holdings === undefined) {
    return (
      <p className="status-message" role="status">
        {budgetTexts.loading}
      </p>
    );
  }

  const active = categories.filter((category) => !category.archived);
  const archived = categories.filter((category) => category.archived);
  const targets: CapitalTargets = { assetClasses, holdings };

  return (
    <div className="budget-categories">
      {KINDS.map((kind) => (
        <KindSection
          key={kind}
          kind={kind}
          categories={active.filter((category) => category.kind === kind)}
          targets={targets}
          deletion={deletion}
          focusHeading={() => focusHeading(kind)}
          headingRef={(element) => {
            headingsRef.current[kind] = element;
          }}
        />
      ))}
      <ArchivedCategories
        categories={archived}
        targets={targets}
        deletion={deletion}
        focusHeading={focusHeading}
      />
    </div>
  );
}
