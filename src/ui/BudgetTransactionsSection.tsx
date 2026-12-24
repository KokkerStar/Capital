import { useRef, useState, type JSX } from 'react';
import {
  useBudgetCategories,
  useBudgetSettings,
  useCapitalService,
  useToday,
  useTransactions,
} from '../app';
import {
  addMonths,
  BASE_CURRENCY,
  clampToStartYear,
  firstBudgetMonth,
  firstDayOf,
  formatIsoDate,
  formatMoney,
  formatAmountInput,
  monthOf,
  periodRange,
  type BudgetCategory,
  type BudgetKind,
  type IsoDate,
  type IsoMonth,
  type Transaction,
} from '../domain';
import { buildMonthView, type TransactionRow } from './budgetTransactionsData';
import { IconButton } from './IconButton';
import { TransactionForm } from './TransactionForm';
import { budgetTexts, monthLabel, shiftedNote, texts, transactionActionLabel } from './texts';

const KINDS: readonly BudgetKind[] = ['income', 'expense', 'savings'];

function money(amountMinor: number): string {
  return formatMoney(amountMinor, BASE_CURRENCY);
}

function signedMoney(signedMinor: number): string {
  return `${signedMinor < 0 ? '−' : '+'}${money(Math.abs(signedMinor))}`;
}

function negativeClass(base: string, amountMinor: number): string {
  return amountMinor < 0 ? `${base} amount-negative` : base;
}

function sortCategories(categories: readonly BudgetCategory[]): BudgetCategory[] {
  return [...categories].sort(
    (a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || a.order - b.order,
  );
}

interface RowProps {
  row: TransactionRow;
  categories: readonly BudgetCategory[];
  minDate: IsoDate;
  editing: boolean;
  confirming: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onConfirmDelete: () => Promise<void>;
  onCancelDelete: () => void;
  onCloseEdit: (saved?: Transaction) => void;
}

function TransactionItem({
  row,
  categories,
  minDate,
  editing,
  confirming,
  onEdit,
  onDelete,
  onConfirmDelete,
  onCancelDelete,
  onCloseEdit,
}: RowProps): JSX.Element {
  const service = useCapitalService();
  const [busy, setBusy] = useState(false);
  const tx = row.transaction;
  const date = formatIsoDate(tx.date);
  const categoryName = row.category?.name ?? budgetTexts.txUnknownCategory;
  const amount = signedMoney(row.signedMinor);

  if (editing) {
    return (
      <li className="transaction-item">
        <TransactionForm
          legend={budgetTexts.txFormEditLegend}
          initial={{
            date: tx.date,
            kind: tx.kind,
            categoryId: tx.categoryId,
            amount: formatAmountInput(tx.amountMinor),
            details: tx.details ?? '',
          }}
          categories={categories}
          minDate={minDate}
          currentCategoryId={tx.categoryId}
          onSubmit={(draft) => service.updateTransaction(tx.id, draft)}
          onSaved={(saved) => onCloseEdit(saved)}
          onCancel={() => onCloseEdit()}
        />
      </li>
    );
  }

  return (
    <li className={`transaction-item${confirming ? ' transaction-item-confirming' : ''}`}>
      <div className="transaction-main">
        <span className="transaction-date">
          {date}
          {row.shifted ? (
            <span className="transaction-shifted">
              {' '}
              {shiftedNote(formatIsoDate(row.effectiveDate))}
            </span>
          ) : null}
        </span>
        <span className="transaction-category">
          {categoryName}
          <span className="transaction-kind-label">
            <span className="transaction-separator"> · </span>
            {budgetTexts.kindSingular[tx.kind]}
          </span>
        </span>
        {tx.details ? <span className="transaction-details">{tx.details}</span> : null}
      </div>
      <div className="transaction-amounts">
        <span className={negativeClass('transaction-amount', row.signedMinor)}>{amount}</span>
        <span className={negativeClass('transaction-balance', row.balanceMinor)}>
          {budgetTexts.txBalance} {money(row.balanceMinor)}
        </span>
      </div>
      <div className="action-group">
        {confirming ? (
          <>
            <button
              type="button"
              className="btn btn-danger-solid"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                void onConfirmDelete().finally(() => setBusy(false));
              }}
            >
              {texts.confirmDeleteButton}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={onCancelDelete}
            >
              {texts.cancelButton}
            </button>
          </>
        ) : (
          <>
            <IconButton
              icon="edit"
              title={texts.editButton}
              label={transactionActionLabel('edit', date, categoryName, amount)}
              onClick={onEdit}
            />
            <IconButton
              icon="delete"
              title={texts.deleteButton}
              danger
              label={transactionActionLabel('delete', date, categoryName, amount)}
              onClick={onDelete}
            />
          </>
        )}
      </div>
    </li>
  );
}

export function BudgetTransactionsSection(): JSX.Element {
  const service = useCapitalService();
  const today = useToday();
  const [selectedMonth, setMonth] = useState<IsoMonth>(() => monthOf(today));
  const settings = useBudgetSettings();
  const month = settings
    ? clampToStartYear(selectedMonth, settings.budgetStartYear)
    : selectedMonth;
  const [kindFilter, setKindFilter] = useState<BudgetKind | ''>('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);

  const monthEnd = periodRange({ kind: 'month', month }).end;
  const transactions = useTransactions({ to: monthEnd });
  const categories = useBudgetCategories({ includeArchived: true });

  if (!transactions || !categories || !settings) {
    return <p className="empty-hint">{budgetTexts.loading}</p>;
  }
  if (categories.length === 0) {
    return <p className="empty-hint">{budgetTexts.txNoCategories}</p>;
  }

  const firstMonth = firstBudgetMonth(settings.budgetStartYear);
  const minDate = firstDayOf(firstMonth);
  const sorted = sortCategories(categories);
  const filter: { kind?: BudgetKind; categoryId?: string } = {};
  if (kindFilter !== '') filter.kind = kindFilter;
  if (categoryFilter !== '') filter.categoryId = categoryFilter;
  const view = buildMonthView({
    transactions,
    categories,
    month,
    shift: settings.lateIncomeShift,
    filter,
  });
  const filterCategories = sorted.filter((c) => kindFilter === '' || c.kind === kindFilter);
  const balanceMonth = view.totals.balanceMinor;

  function changeMonth(delta: number): void {
    setMonth(addMonths(month, delta));
    setEditingId(null);
    setConfirmingId(null);
  }

  const summary: [string, number][] = [
    [budgetTexts.txSummaryIncome, view.totals.incomeMinor],
    [budgetTexts.txSummaryExpense, view.totals.expenseMinor],
    [budgetTexts.txSummarySavings, view.totals.savingsMinor],
    [budgetTexts.txSummaryBalance, balanceMonth],
    [budgetTexts.txSummaryClosing, view.closingBalanceMinor],
  ];

  return (
    <div className="budget-transactions">
      <div className="plan-year-bar">
        <button
          type="button"
          className="btn btn-secondary"
          aria-label={budgetTexts.previousMonth}
          disabled={month <= firstMonth}
          onClick={() => changeMonth(-1)}
        >
          ‹
        </button>
        <span className="plan-year" aria-live="polite" aria-label={budgetTexts.txMonthLabel}>
          {monthLabel(month)}
        </span>
        <button
          type="button"
          className="btn btn-secondary"
          aria-label={budgetTexts.nextMonth}
          onClick={() => changeMonth(1)}
        >
          ›
        </button>
      </div>

      <dl className="transaction-summary" aria-label={budgetTexts.txSummaryLabel}>
        {summary.map(([label, value]) => (
          <div key={label} className="transaction-summary-item">
            <dt>{label}</dt>
            <dd className={negativeClass('', value).trim() || undefined}>{money(value)}</dd>
          </div>
        ))}
      </dl>

      <div className="form-row transaction-filters">
        <div className="field">
          <label htmlFor="tx-filter-kind">{budgetTexts.txFilterKind}</label>
          <select
            id="tx-filter-kind"
            value={kindFilter}
            onChange={(event) => {
              setKindFilter(event.target.value as BudgetKind | '');
              setCategoryFilter('');
            }}
          >
            <option value="">{budgetTexts.txFilterAll}</option>
            {KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {budgetTexts.kindTitles[kind]}
              </option>
            ))}
          </select>
        </div>
        <div className="field field-grow">
          <label htmlFor="tx-filter-category">{budgetTexts.txFilterCategory}</label>
          <select
            id="tx-filter-category"
            value={categoryFilter}
            onChange={(event) => setCategoryFilter(event.target.value)}
          >
            <option value="">{budgetTexts.txFilterAll}</option>
            {filterCategories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
                {category.archived ? ` ${budgetTexts.planArchivedSuffix}` : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {adding ? (
        <TransactionForm
          legend={budgetTexts.txFormAddLegend}
          initial={{
            date: today < minDate ? minDate : today,
            kind: 'expense',
            categoryId: '',
            amount: '',
            details: '',
          }}
          minDate={minDate}
          categories={categories}
          onSubmit={(draft) => service.addTransaction(draft)}
          onSaved={(saved) => {
            setAdding(false);
            setMonth(monthOf(saved.date));
            queueMicrotask(() => addButtonRef.current?.focus());
          }}
          onCancel={() => {
            setAdding(false);
            queueMicrotask(() => addButtonRef.current?.focus());
          }}
        />
      ) : (
        <button
          ref={addButtonRef}
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setEditingId(null);
            setConfirmingId(null);
            setAdding(true);
          }}
        >
          {budgetTexts.txAdd}
        </button>
      )}

      {error ? (
        <p className="form-alert" role="alert">
          {error}
        </p>
      ) : null}

      {view.rows.length === 0 ? (
        <p className="empty-hint">{budgetTexts.txEmpty}</p>
      ) : (
        <ul className="transaction-list" aria-label={budgetTexts.txListLabel}>
          {view.rows.map((row) => (
            <TransactionItem
              key={row.transaction.id}
              row={row}
              categories={categories}
              minDate={minDate}
              editing={editingId === row.transaction.id}
              confirming={confirmingId === row.transaction.id}
              onEdit={() => {
                setAdding(false);
                setConfirmingId(null);
                setError(null);
                setEditingId(row.transaction.id);
              }}
              onDelete={() => {
                setEditingId(null);
                setError(null);
                setConfirmingId(row.transaction.id);
              }}
              onCancelDelete={() => setConfirmingId(null)}
              onConfirmDelete={async () => {
                try {
                  await service.deleteTransaction(row.transaction.id);
                  setConfirmingId(null);
                } catch {
                  setError(budgetTexts.commandError);
                }
              }}
              onCloseEdit={(saved) => {
                setEditingId(null);
                if (saved) {
                  setMonth(monthOf(saved.date));
                }
              }}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
