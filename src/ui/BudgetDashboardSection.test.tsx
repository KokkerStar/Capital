import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { budgetTexts, planCellLabel, texts } from './texts';

function deleteDb(name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve();
  });
}

type User = ReturnType<typeof userEvent.setup>;
type Kind = 'income' | 'expense' | 'savings';

const now = new Date();
const YEAR = now.getFullYear();
const MONTH_INDEX = now.getMonth();
const MONTH = String(MONTH_INDEX + 1).padStart(2, '0');
const DATE = `${YEAR}-${MONTH}-01`;

function norm(text: string | null | undefined): string {
  return (text ?? '').replace(/\s/g, ' ');
}

describe('BudgetDashboardSection (via App)', () => {
  const createdDbs: string[] = [];

  afterEach(async () => {
    cleanup();
    while (createdDbs.length > 0) {
      await deleteDb(createdDbs.pop()!);
    }
  });

  async function renderBudget(): Promise<User> {
    const user = userEvent.setup();
    const dbName = `capital-test-${crypto.randomUUID()}`;
    createdDbs.push(dbName);
    render(<App dbName={dbName} />);
    await screen.findByRole('heading', { level: 2, name: texts.dashboardTitle });
    await user.click(screen.getByRole('button', { name: texts.navBudget }));
    await screen.findByRole('heading', { level: 2, name: budgetTexts.title });
    return user;
  }

  function tab(name: string): HTMLElement {
    const tabs = screen.getByRole('group', { name: budgetTexts.tabsLabel });
    return within(tabs).getByRole('button', { name });
  }

  async function addCategory(user: User, kind: Kind, name: string): Promise<void> {
    const section = await screen.findByRole('region', { name: budgetTexts.kindTitles[kind] });
    await user.type(within(section).getByLabelText(budgetTexts.newCategoryLabel), name);
    await user.click(within(section).getByRole('button', { name: budgetTexts.addButton }));
    await within(section).findByText(name);
  }

  async function setPlan(user: User, name: string, value: string): Promise<void> {
    const input = await screen.findByLabelText(planCellLabel(name, MONTH_INDEX, YEAR));
    await user.clear(input);
    await user.type(input, `${value}{Tab}`);
  }

  async function addTx(user: User, kind: Kind, category: string, amount: string): Promise<void> {
    const before = document.querySelectorAll('.transaction-item').length;
    await user.click(await screen.findByRole('button', { name: budgetTexts.txAdd }));
    const form = screen.getByRole('group', { name: budgetTexts.txFormAddLegend });
    await user.click(within(form).getByLabelText(budgetTexts.kindSingular[kind]));
    fireEvent.change(within(form).getByLabelText(budgetTexts.txDateLabel), {
      target: { value: DATE },
    });
    await user.selectOptions(within(form).getByLabelText(budgetTexts.txCategoryLabel), category);
    await user.type(within(form).getByLabelText(budgetTexts.txAmountLabel), amount);
    await user.click(within(form).getByRole('button', { name: texts.saveButton }));
    await expect.poll(() => document.querySelectorAll('.transaction-item').length).toBe(before + 1);
  }

  async function seed(user: User): Promise<void> {
    await user.click(tab(budgetTexts.tabCategories));
    await addCategory(user, 'income', 'Wpływ A');
    await addCategory(user, 'expense', 'Wydatek B');
    await addCategory(user, 'expense', 'Wydatek C');
    await addCategory(user, 'savings', 'Oszczędność C');
    await user.click(tab(budgetTexts.tabPlan));
    await user.click(await screen.findByRole('button', { name: budgetTexts.planModeEdit }));
    await setPlan(user, 'Wpływ A', '5000');
    await setPlan(user, 'Wydatek B', '1000');
    await setPlan(user, 'Oszczędność C', '500');
    await user.click(tab(budgetTexts.tabTransactions));
    await addTx(user, 'income', 'Wpływ A', '5000');
    await addTx(user, 'expense', 'Wydatek B', '1200');
    await addTx(user, 'expense', 'Wydatek C', '200');
    await addTx(user, 'savings', 'Oszczędność C', '1000');
    await user.click(tab(budgetTexts.tabDashboard));
  }

  function kpi(label: string): string {
    const list = screen.getByLabelText(budgetTexts.dashKpiLabel);
    const term = within(list).getByText(label, { selector: 'dt' });
    return Array.from(term.parentElement!.querySelectorAll('dd'))
      .map((dd) => norm(dd.textContent))
      .join(' | ');
  }

  function row(table: HTMLElement, name: string): HTMLElement {
    const header = within(table).getByRole('rowheader', { name: new RegExp(`^${name}`) });
    return header.closest('tr')!;
  }

  function rowCells(table: HTMLElement, name: string): HTMLElement[] {
    return within(row(table, name)).getAllByRole('cell');
  }

  function rowText(table: HTMLElement, name: string): string[] {
    return Array.from(row(table, name).children).map((cell) => norm(cell.textContent));
  }

  it('asks to add categories when there are none, and still shows the capital', async () => {
    await renderBudget();
    expect(await screen.findByText(budgetTexts.dashNoCategories)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: budgetTexts.dashCapitalTitle })).toBeInTheDocument();
  });

  it('leads with the balance and shows the three kinds against the plan', async () => {
    const user = await renderBudget();
    await seed(user);

    const list = await screen.findByLabelText(budgetTexts.dashKpiLabel);
    expect(list.querySelectorAll('dt')).toHaveLength(4);
    expect(list.querySelector('dt')).toHaveTextContent(budgetTexts.dashBalance);
    expect(kpi(budgetTexts.dashBalance)).toMatch(
      /^2600,00 zł \| Stopa oszczędności 20,00% · minęło \d+ z \d+ dni$/,
    );
    expect(kpi('Wpływy')).toBe('5000,00 zł | z planu 5000,00 zł');
    expect(kpi('Wydatki')).toBe('1400,00 zł | z planu 1000,00 zł');
    expect(kpi('Oszczędności')).toBe('1000,00 zł | z planu 500,00 zł');
  });

  it('shows performance in three columns and marks only overspent expenses', async () => {
    const user = await renderBudget();
    await seed(user);
    await screen.findByLabelText(budgetTexts.dashKpiLabel);

    const expenses = screen.getByRole('table', { name: 'Wydatki' });
    expect(
      within(expenses)
        .getAllByRole('columnheader')
        .map((th) => th.textContent),
    ).toEqual(['Kategoria', 'Wykonanie', 'Do planu']);
    expect(rowText(expenses, 'Wydatek B')).toEqual([
      'Wydatek B 120,00% planu',
      '1200,00 zł z 1000,00 zł',
      '-200,00 zł',
    ]);
    expect(rowText(expenses, 'Wydatek C')).toEqual([
      'Wydatek C bez planu',
      '200,00 zł',
      '-200,00 zł',
    ]);
    expect(rowText(expenses, 'Razem')).toEqual([
      'Razem 140,00% planu',
      '1400,00 zł z 1000,00 zł',
      '-400,00 zł',
    ]);
    for (const name of ['Wydatek B', 'Wydatek C', 'Razem']) {
      expect(rowCells(expenses, name)[1]).toHaveClass('amount-negative');
    }

    const savings = screen.getByRole('table', { name: 'Oszczędności' });
    expect(rowText(savings, 'Oszczędność C')[2]).toBe('-500,00 zł');
    expect(rowCells(savings, 'Oszczędność C')[1]).not.toHaveClass('amount-negative');

    for (const kind of ['Wpływy', 'Wydatki', 'Oszczędności']) {
      expect(screen.getByRole('region', { name: `Tabela: ${kind}` })).toHaveAttribute(
        'tabindex',
        '0',
      );
    }
  });

  it('does not go back before the start year and opens on a later one', async () => {
    const user = await renderBudget();
    await seed(user);
    await screen.findByLabelText(budgetTexts.dashKpiLabel);
    const previous = () => screen.getByRole('button', { name: budgetTexts.previousYear });
    expect(previous()).toBeDisabled();

    async function saveStartYear(year: number): Promise<void> {
      await user.click(tab(budgetTexts.tabSettings));
      const input = await screen.findByLabelText(budgetTexts.startYearLabel);
      await user.clear(input);
      await user.type(input, String(year));
      await user.click(screen.getByRole('button', { name: texts.saveButton }));
      await screen.findByText(budgetTexts.settingsSaved);
      await user.click(tab(budgetTexts.tabDashboard));
      await screen.findByLabelText(budgetTexts.dashKpiLabel);
    }

    await saveStartYear(YEAR - 1);
    await user.click(previous());
    expect(screen.getByLabelText(budgetTexts.dashYearLabel)).toHaveTextContent(String(YEAR - 1));
    expect(previous()).toBeDisabled();

    await saveStartYear(YEAR + 1);
    expect(screen.getByLabelText(budgetTexts.dashYearLabel)).toHaveTextContent(String(YEAR + 1));
    expect(screen.getByLabelText(budgetTexts.dashPeriodLabel)).toHaveValue('01');
    expect(previous()).toBeDisabled();
    await user.selectOptions(screen.getByLabelText(budgetTexts.dashPeriodLabel), 'maj');
    expect(screen.getByLabelText(budgetTexts.dashPeriodLabel)).toHaveValue('05');

    await saveStartYear(YEAR);
    expect(kpi('Wydatki')).toBe('1400,00 zł | z planu 1000,00 zł');
  });

  it('charts the months and the categories, but not the transactions list', async () => {
    const user = await renderBudget();
    await seed(user);
    await screen.findByLabelText(budgetTexts.dashKpiLabel);

    const months = screen.getByRole('table', { name: `Wykonanie i plan w ${YEAR}` });
    const monthName = `${budgetTexts.monthLong[MONTH_INDEX]} ${YEAR}`;
    const monthCells = [
      '5000,00 zł',
      '5000,00 zł',
      '1400,00 zł',
      '1000,00 zł',
      '1000,00 zł',
      '500,00 zł',
    ];
    expect(rowText(months, monthName).slice(1)).toEqual(monthCells);

    const card = screen.getByRole('region', { name: budgetTexts.dashCategoriesTitle });
    const legend = (kind: string): string[] =>
      within(within(card).getByRole('list', { name: kind }))
        .getAllByRole('listitem')
        .map((item) => norm(item.textContent));
    expect(legend('Wydatki')).toEqual(['Wydatek B1200,00 zł', 'Wydatek C200,00 zł']);
    expect(within(card).getAllByTestId('budget-donut')).toHaveLength(3);
    await expect.poll(() => card.querySelectorAll('svg.recharts-surface').length).toBe(3);

    const switcher = within(card).getByRole('group', { name: budgetTexts.dashCategoriesSwitch });
    const shown = () => card.querySelector('.category-chart[data-selected] h4')?.textContent;
    expect(shown()).toBe('Wydatki');
    await user.click(within(switcher).getByRole('button', { name: 'Wpływy' }));
    expect(shown()).toBe('Wpływy');

    // Inny miesiąc: bez wykonania nie ma pierścieni, a słupki całego roku zostają.
    await user.selectOptions(
      screen.getByLabelText(budgetTexts.dashPeriodLabel),
      budgetTexts.monthLong[(MONTH_INDEX + 1) % 12]!,
    );
    expect(screen.queryByRole('region', { name: budgetTexts.dashCategoriesTitle })).toBeNull();
    expect(
      rowText(screen.getByRole('table', { name: `Wykonanie i plan w ${YEAR}` }), monthName).slice(
        1,
      ),
    ).toEqual(monthCells);

    await user.click(tab(budgetTexts.tabTransactions));
    await screen.findByRole('button', { name: budgetTexts.txAdd });
    expect(document.querySelector('svg.recharts-surface')).toBeNull();
  });

  it('shows the whole-year charts on the main dashboard', async () => {
    const user = await renderBudget();
    const goHome = async (): Promise<void> => {
      const nav = screen.getByRole('navigation', { name: texts.navLabel });
      await user.click(within(nav).getByRole('button', { name: texts.navDashboard }));
      await screen.findByTestId('net-capital');
    };
    await goHome();
    expect(screen.queryByTestId('budget-months')).toBeNull();

    await user.click(screen.getByRole('button', { name: texts.navBudget }));
    await seed(user);
    await goHome();

    const months = await screen.findByRole('table', {
      name: `${budgetTexts.dashMainMonthsTitle} ${YEAR}`,
    });
    expect(rowText(months, `${budgetTexts.monthLong[MONTH_INDEX]} ${YEAR}`)[3]).toBe('1400,00 zł');
    const card = screen.getByRole('region', {
      name: `${budgetTexts.dashMainCategoriesTitle} ${YEAR}`,
    });
    expect(norm(within(card).getByRole('list', { name: 'Wydatki' }).textContent)).toBe(
      'Wydatek B1200,00 złWydatek C200,00 zł',
    );
  });

  it('labels the category charts as the plan until the first transaction', async () => {
    const user = await renderBudget();
    await user.click(tab(budgetTexts.tabCategories));
    await addCategory(user, 'expense', 'Wydatek B');
    await user.click(tab(budgetTexts.tabPlan));
    await user.click(await screen.findByRole('button', { name: budgetTexts.planModeEdit }));
    await setPlan(user, 'Wydatek B', '1000');
    await user.click(tab(budgetTexts.tabDashboard));

    const card = await screen.findByRole('region', { name: budgetTexts.dashCategoriesTitle });
    expect(within(card).getByText(budgetTexts.dashCategoriesPlanNote)).toBeInTheDocument();
    expect(within(card).getByRole('heading', { name: 'Wydatki · Plan' })).toBeInTheDocument();
    expect(norm(within(card).getByRole('list', { name: 'Wydatki' }).textContent)).toBe(
      'Wydatek B1000,00 zł',
    );

    await user.click(tab(budgetTexts.tabTransactions));
    await addTx(user, 'expense', 'Wydatek B', '200');
    await user.click(tab(budgetTexts.tabDashboard));
    const after = await screen.findByRole('region', { name: budgetTexts.dashCategoriesTitle });
    expect(within(after).queryByText(budgetTexts.dashCategoriesPlanNote)).toBeNull();
    expect(within(after).getByRole('heading', { name: 'Wydatki' })).toBeInTheDocument();
    expect(norm(within(after).getByRole('list', { name: 'Wydatki' }).textContent)).toBe(
      'Wydatek B200,00 zł',
    );
  });

  it('switches to the whole year and to an empty year', async () => {
    const user = await renderBudget();
    await seed(user);
    await screen.findByLabelText(budgetTexts.dashKpiLabel);

    await user.selectOptions(
      screen.getByLabelText(budgetTexts.dashPeriodLabel),
      budgetTexts.dashWholeYear,
    );
    expect(kpi('Wydatki')).toBe('1400,00 zł | z planu 1000,00 zł');
    expect(kpi(budgetTexts.dashBalance)).toMatch(/ z 36[56] dni$/);

    await user.click(screen.getByRole('button', { name: budgetTexts.nextYear }));
    expect(screen.getByLabelText(budgetTexts.dashYearLabel)).toHaveTextContent(String(YEAR + 1));
    expect(await screen.findAllByText(budgetTexts.dashEmptySection)).toHaveLength(3);
    expect(screen.queryByTestId('budget-months')).toBeNull();
    expect(screen.queryByTestId('budget-donut')).toBeNull();
    expect(kpi(budgetTexts.dashBalance)).toContain('Stopa oszczędności — ·');
  });
});
