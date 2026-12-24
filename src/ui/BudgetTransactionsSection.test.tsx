import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { formatMoney } from '../domain';
import { App } from './App';
import {
  beforeStartYearText,
  budgetTexts,
  monthLabel,
  texts,
  transactionActionLabel,
} from './texts';

function deleteDb(name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve();
  });
}

function norm(text: string | null | undefined): string {
  return (text ?? '').replace(/\s/g, ' ');
}

type User = ReturnType<typeof userEvent.setup>;
type Kind = 'income' | 'expense' | 'savings';

describe('BudgetTransactionsSection (via App)', () => {
  const createdDbs: string[] = [];

  afterEach(async () => {
    cleanup();
    while (createdDbs.length > 0) {
      await deleteDb(createdDbs.pop()!);
    }
  });

  async function renderBudget(): Promise<{ user: User }> {
    const user = userEvent.setup();
    const dbName = `capital-test-${crypto.randomUUID()}`;
    createdDbs.push(dbName);
    render(<App dbName={dbName} />);
    await screen.findByRole('heading', { level: 2, name: texts.dashboardTitle });
    await user.click(screen.getByRole('button', { name: texts.navBudget }));
    await screen.findByRole('heading', { level: 2, name: budgetTexts.title });
    await user.click(screen.getByRole('button', { name: budgetTexts.tabCategories }));
    await screen.findAllByRole('heading', { level: 3 });
    return { user };
  }

  async function addCategory(user: User, kind: Kind, name: string): Promise<void> {
    const section = screen.getByRole('region', { name: budgetTexts.kindTitles[kind] });
    await user.type(within(section).getByLabelText(budgetTexts.newCategoryLabel), name);
    await user.click(within(section).getByRole('button', { name: budgetTexts.addButton }));
    await within(section).findByText(name);
  }

  async function openTransactions(user: User): Promise<void> {
    await user.click(screen.getByRole('button', { name: budgetTexts.tabTransactions }));
  }

  async function fillForm(
    user: User,
    values: { date?: string; kind?: Kind; category?: string; amount?: string; details?: string },
  ): Promise<void> {
    const form = screen.getByRole('group', { name: /^(Nowa transakcja|Edycja transakcji)$/ });
    if (values.kind) {
      await user.click(within(form).getByLabelText(budgetTexts.kindSingular[values.kind]));
    }
    if (values.date) {
      fireEvent.change(within(form).getByLabelText(budgetTexts.txDateLabel), {
        target: { value: values.date },
      });
    }
    if (values.category) {
      await user.selectOptions(
        within(form).getByLabelText(budgetTexts.txCategoryLabel),
        values.category,
      );
    }
    if (values.amount !== undefined) {
      const amount = within(form).getByLabelText(budgetTexts.txAmountLabel);
      await user.clear(amount);
      if (values.amount !== '') {
        await user.type(amount, values.amount);
      }
    }
    if (values.details) {
      await user.type(within(form).getByLabelText(budgetTexts.txDetailsLabel), values.details);
    }
  }

  async function addTransaction(
    user: User,
    values: { date: string; kind: Kind; category: string; amount: string },
  ): Promise<void> {
    await user.click(await screen.findByRole('button', { name: budgetTexts.txAdd }));
    await fillForm(user, values);
    await user.click(screen.getByRole('button', { name: texts.saveButton }));
    await screen.findByRole('button', { name: budgetTexts.txAdd });
    await screen.findByRole('list', { name: budgetTexts.txListLabel });
  }

  function summaryValue(label: string): string {
    const summary = screen.getByLabelText(budgetTexts.txSummaryLabel);
    const term = within(summary).getByText(label, { selector: 'dt' });
    return norm(term.nextElementSibling?.textContent);
  }

  function items(): HTMLElement[] {
    const list = screen.queryByRole('list', { name: budgetTexts.txListLabel });
    return list ? within(list).getAllByRole('listitem') : [];
  }

  it('asks to add categories when there are none', async () => {
    const { user } = await renderBudget();
    await openTransactions(user);
    expect(await screen.findByText(budgetTexts.txNoCategories)).toBeInTheDocument();
  });

  it('adds an expense and shows the row, balance and summary', async () => {
    const { user } = await renderBudget();
    await addCategory(user, 'expense', 'Wydatek B');
    await openTransactions(user);

    await addTransaction(user, {
      date: '2026-12-12',
      kind: 'expense',
      category: 'Wydatek B',
      amount: '1200,50',
    });

    expect(screen.getByLabelText(budgetTexts.txMonthLabel)).toHaveTextContent(
      monthLabel('2026-12'),
    );
    expect(screen.queryByRole('group', { name: budgetTexts.txFormAddLegend })).toBeNull();
    const [row] = items();
    expect(norm(row?.textContent)).toContain('12.12.2026');
    expect(norm(row?.textContent)).toContain('−1200,50 zł');
    expect(norm(row?.textContent)).toContain(`${budgetTexts.txBalance} -1200,50 zł`);
    expect(summaryValue(budgetTexts.txSummaryExpense)).toBe('1200,50 zł');
  });

  it('shows field errors and saves nothing for empty amount, zero and missing category', async () => {
    const { user } = await renderBudget();
    await addCategory(user, 'expense', 'Wydatek B');
    await openTransactions(user);
    await user.click(await screen.findByRole('button', { name: budgetTexts.txAdd }));

    await user.click(screen.getByRole('button', { name: texts.saveButton }));
    expect(screen.getByText(budgetTexts.txErrors.category)).toBeInTheDocument();
    expect(screen.getByLabelText(budgetTexts.txAmountLabel)).toHaveAccessibleDescription(
      texts.validation.required,
    );

    await fillForm(user, { category: 'Wydatek B', amount: '0' });
    await user.click(screen.getByRole('button', { name: texts.saveButton }));
    expect(screen.getByLabelText(budgetTexts.txAmountLabel)).toHaveAccessibleDescription(
      budgetTexts.txErrors.positive,
    );
    expect(screen.queryByText(budgetTexts.txErrors.category)).toBeNull();

    await user.click(screen.getByRole('button', { name: texts.cancelButton }));
    expect(screen.getByText(budgetTexts.txEmpty)).toBeInTheDocument();
  });

  it('limits form categories to the chosen kind', async () => {
    const { user } = await renderBudget();
    await addCategory(user, 'income', 'Wpływ A');
    await addCategory(user, 'expense', 'Wydatek B');
    await openTransactions(user);
    await user.click(await screen.findByRole('button', { name: budgetTexts.txAdd }));
    const form = screen.getByRole('group', { name: budgetTexts.txFormAddLegend });
    const select = within(form).getByLabelText(budgetTexts.txCategoryLabel);

    const names = () =>
      within(select)
        .getAllByRole('option')
        .map((o) => o.textContent);
    expect(names()).toEqual([budgetTexts.txCategoryPlaceholder, 'Wydatek B']);
    await user.selectOptions(select, 'Wydatek B');

    await user.click(within(form).getByLabelText(budgetTexts.kindSingular.income));
    expect(names()).toEqual([budgetTexts.txCategoryPlaceholder, 'Wpływ A']);
    expect(select).toHaveValue('');
  });

  it('edits an amount and deletes only after confirmation', async () => {
    const { user } = await renderBudget();
    await addCategory(user, 'income', 'Wpływ A');
    await addCategory(user, 'expense', 'Wydatek B');
    await openTransactions(user);
    await addTransaction(user, {
      date: '2026-12-10',
      kind: 'income',
      category: 'Wpływ A',
      amount: '5000',
    });
    await addTransaction(user, {
      date: '2026-12-12',
      kind: 'expense',
      category: 'Wydatek B',
      amount: '1200,50',
    });

    await user.click(
      screen.getByRole('button', {
        name: transactionActionLabel(
          'edit',
          '12.12.2026',
          'Wydatek B',
          `−${formatMoney(120_050, 'PLN')}`,
        ),
      }),
    );
    await fillForm(user, { amount: '1300' });
    await user.click(screen.getByRole('button', { name: texts.saveButton }));
    await screen.findByText('−1300,00 zł');
    expect(norm(items()[1]?.textContent)).toContain(`${budgetTexts.txBalance} 3700,00 zł`);

    const deleteIncome = transactionActionLabel(
      'delete',
      '10.12.2026',
      'Wpływ A',
      `+${formatMoney(500_000, 'PLN')}`,
    );
    await user.click(screen.getByRole('button', { name: deleteIncome }));
    await user.click(screen.getByRole('button', { name: texts.cancelButton }));
    expect(items()).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: deleteIncome }));
    await user.click(screen.getByRole('button', { name: texts.confirmDeleteButton }));
    await expect.poll(() => items().length).toBe(1);
    expect(norm(items()[0]?.textContent)).toContain(`${budgetTexts.txBalance} -1300,00 zł`);
  });

  it('marks a late income as counted from the next month', async () => {
    const { user } = await renderBudget();
    await addCategory(user, 'income', 'Wpływ A');
    await user.click(screen.getByRole('button', { name: budgetTexts.tabSettings }));
    await user.click(await screen.findByLabelText(budgetTexts.shiftEnabledLabel));
    await user.click(screen.getByRole('button', { name: texts.saveButton }));
    await screen.findByText(budgetTexts.settingsSaved);
    await openTransactions(user);

    await addTransaction(user, {
      date: '2026-12-28',
      kind: 'income',
      category: 'Wpływ A',
      amount: '1000',
    });

    expect(norm(items()[0]?.textContent)).toContain('liczone od 01.01.2027');
    expect(summaryValue(budgetTexts.txSummaryIncome)).toBe('0,00 zł');
    await user.click(screen.getByRole('button', { name: budgetTexts.nextMonth }));
    expect(summaryValue(budgetTexts.txSummaryIncome)).toBe('1000,00 zł');
  });

  it('filters by kind and category without changing the summary', async () => {
    const { user } = await renderBudget();
    await addCategory(user, 'income', 'Wpływ A');
    await addCategory(user, 'expense', 'Wydatek B');
    await addCategory(user, 'expense', 'Wydatek C');
    await openTransactions(user);
    const base = { date: '2026-12-05' };
    await addTransaction(user, { ...base, kind: 'income', category: 'Wpływ A', amount: '100' });
    await addTransaction(user, { ...base, kind: 'expense', category: 'Wydatek B', amount: '10' });
    await addTransaction(user, { ...base, kind: 'expense', category: 'Wydatek C', amount: '20' });
    await expect.poll(() => items().length).toBe(3);
    const income = summaryValue(budgetTexts.txSummaryIncome);

    await user.selectOptions(screen.getByLabelText(budgetTexts.txFilterKind), 'Wydatki');
    expect(items()).toHaveLength(2);
    await user.selectOptions(screen.getByLabelText(budgetTexts.txFilterCategory), 'Wydatek C');
    expect(items()).toHaveLength(1);
    expect(norm(items()[0]?.textContent)).toContain('Wydatek C');
    expect(summaryValue(budgetTexts.txSummaryIncome)).toBe(income);
    expect(summaryValue(budgetTexts.txSummaryExpense)).toBe('30,00 zł');
  });

  it('switches months and shows the empty state in an empty month', async () => {
    const { user } = await renderBudget();
    await addCategory(user, 'expense', 'Wydatek B');
    await openTransactions(user);
    await addTransaction(user, {
      date: '2026-12-12',
      kind: 'expense',
      category: 'Wydatek B',
      amount: '10',
    });

    await user.click(screen.getByRole('button', { name: budgetTexts.nextMonth }));
    expect(screen.getByLabelText(budgetTexts.txMonthLabel)).toHaveTextContent(
      monthLabel('2027-01'),
    );
    expect(screen.getByText(budgetTexts.txEmpty)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: budgetTexts.previousMonth }));
    expect(screen.getByLabelText(budgetTexts.txMonthLabel)).toHaveTextContent(
      monthLabel('2026-12'),
    );
    expect(items()).toHaveLength(1);
  });

  it('rejects a date before the start year and stops at its January', async () => {
    const { user } = await renderBudget();
    await addCategory(user, 'expense', 'Wydatek B');
    await openTransactions(user);
    const startYear = new Date().getFullYear();

    await user.click(await screen.findByRole('button', { name: budgetTexts.txAdd }));
    const form = screen.getByRole('group', { name: budgetTexts.txFormAddLegend });
    const date = within(form).getByLabelText(budgetTexts.txDateLabel);
    fireEvent.change(date, { target: { value: `${startYear - 1}-12-31` } });
    await user.selectOptions(within(form).getByLabelText(budgetTexts.txCategoryLabel), 'Wydatek B');
    await user.type(within(form).getByLabelText(budgetTexts.txAmountLabel), '10');
    await user.click(within(form).getByRole('button', { name: texts.saveButton }));
    expect(within(form).getByText(beforeStartYearText(String(startYear)))).toBeInTheDocument();
    expect(date).toHaveFocus();

    fireEvent.change(date, { target: { value: `${startYear}-01-01` } });
    await user.click(within(form).getByRole('button', { name: texts.saveButton }));
    await expect.poll(() => items().length).toBe(1);
    expect(screen.getByLabelText(budgetTexts.txMonthLabel)).toHaveTextContent(
      monthLabel(`${startYear}-01`),
    );
    expect(screen.getByRole('button', { name: budgetTexts.previousMonth })).toBeDisabled();
  });
});
