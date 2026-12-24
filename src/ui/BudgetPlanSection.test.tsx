import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { addMonths } from '../domain';
import { App } from './App';
import { PlanCell } from './PlanCell';
import {
  budgetActionLabel,
  budgetTexts,
  planCellLabel,
  planMonthTitle,
  planProposalOpenButton,
  planProposalRateLabel,
  planProposalReplaceLabel,
  planProposalSaveButton,
  planProposalTexts,
  planProposalTitle,
  planTitle,
  tableRegionLabel,
  texts,
} from './texts';

function deleteDb(name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve();
  });
}

const YEAR = new Date().getFullYear();

function norm(text: string | null | undefined): string {
  return (text ?? '').replace(/\s/g, ' ');
}

function rowCells(table: HTMLElement, rowHeader: string): HTMLElement[] {
  const header = within(table).getByRole('rowheader', { name: new RegExp(`^${rowHeader}`) });
  return Array.from(header.closest('tr')!.querySelectorAll('td'));
}

function lastCellText(table: HTMLElement, rowHeader: string): string {
  const cells = rowCells(table, rowHeader);
  return norm(cells[cells.length - 1]!.textContent);
}

describe('BudgetPlanSection (via App)', () => {
  const createdDbs: string[] = [];

  afterEach(async () => {
    vi.useRealTimers();
    cleanup();
    while (createdDbs.length > 0) {
      await deleteDb(createdDbs.pop()!);
    }
  });

  async function renderBudget() {
    const user = userEvent.setup();
    const dbName = `capital-test-${crypto.randomUUID()}`;
    createdDbs.push(dbName);
    render(<App dbName={dbName} />);
    await screen.findByRole('heading', { level: 2, name: texts.dashboardTitle });
    await user.click(screen.getByRole('button', { name: texts.navBudget }));
    await screen.findByRole('heading', { level: 2, name: budgetTexts.title });
    await user.click(screen.getByRole('button', { name: budgetTexts.tabCategories }));
    return { user };
  }

  async function addCategory(
    user: ReturnType<typeof userEvent.setup>,
    kind: 'income' | 'expense' | 'savings',
    name: string,
  ): Promise<void> {
    await screen.findAllByRole('heading', { level: 3 });
    const section = screen.getByRole('region', { name: budgetTexts.kindTitles[kind] });
    await user.type(within(section).getByLabelText(budgetTexts.newCategoryLabel), name);
    await user.click(within(section).getByRole('button', { name: budgetTexts.addButton }));
    await within(section).findByText(name);
  }

  async function openPlan(user: ReturnType<typeof userEvent.setup>): Promise<void> {
    await user.click(screen.getByRole('button', { name: budgetTexts.tabPlan }));
  }

  /** Siatka roku w trybie edycji; plan otwiera się na bieżącym miesiącu w podglądzie. */
  async function openYearEditor(user: ReturnType<typeof userEvent.setup>): Promise<void> {
    await openPlan(user);
    await user.click(await screen.findByRole('button', { name: budgetTexts.planRangeYear }));
    await user.click(screen.getByRole('button', { name: budgetTexts.planModeEdit }));
  }

  async function typeCell(
    user: ReturnType<typeof userEvent.setup>,
    category: string,
    monthIndex: number,
    value: string,
    finish = '{Tab}',
  ): Promise<HTMLElement> {
    const input = await screen.findByLabelText(planCellLabel(category, monthIndex, YEAR));
    await user.clear(input);
    await user.type(input, `${value}${finish}`);
    return input;
  }

  it('asks to add categories when there are none', async () => {
    const { user } = await renderBudget();
    await openPlan(user);
    expect(await screen.findByText(budgetTexts.planEmpty)).toBeInTheDocument();
  });

  it('updates row, section and to-be-allocated totals after editing cells', async () => {
    const { user } = await renderBudget();
    await addCategory(user, 'income', 'Wpływ A');
    await addCategory(user, 'expense', 'Wydatek B');
    await openYearEditor(user);

    await typeCell(user, 'Wpływ A', 0, '5000');
    const income = await screen.findByRole('rowgroup', { name: 'Wpływy' });
    await expect.poll(() => lastCellText(income, 'Wpływ A')).toBe('5000,00 zł');
    expect(lastCellText(income, budgetTexts.planSectionTotal)).toBe('5000,00 zł');
    const allocated = screen.getByRole('rowgroup', { name: budgetTexts.planToBeAllocated });
    expect(norm(rowCells(allocated, budgetTexts.planToBeAllocated)[0]!.textContent)).toBe(
      '5000,00 zł',
    );

    await typeCell(user, 'Wydatek B', 0, '1200,50');
    await expect
      .poll(() => norm(rowCells(allocated, budgetTexts.planToBeAllocated)[0]!.textContent))
      .toBe('3799,50 zł');

    await typeCell(user, 'Wydatek B', 1, '300');
    await expect
      .poll(() => rowCells(allocated, budgetTexts.planToBeAllocated)[1]!.className)
      .toContain('amount-negative');

    const feb = await typeCell(user, 'Wydatek B', 1, '');
    expect(feb).toHaveValue('');
    const expense = screen.getByRole('rowgroup', { name: 'Wydatki' });
    await expect.poll(() => lastCellText(expense, 'Wydatek B')).toBe('1200,50 zł');
    expect(rowCells(allocated, budgetTexts.planToBeAllocated)[1]!.className).not.toContain(
      'amount-negative',
    );
  });

  it('shows one table for the year with four groups in order', async () => {
    const { user } = await renderBudget();
    await addCategory(user, 'income', 'Wpływ A');
    await openYearEditor(user);

    const table = await screen.findByRole('table', { name: planTitle(YEAR) });
    expect(screen.getAllByRole('table')).toHaveLength(1);
    const groups = within(table).getAllByRole('rowgroup');
    const names = ['Wpływy', 'Wydatki', 'Oszczędności', budgetTexts.planToBeAllocated];
    expect(groups).toHaveLength(4);
    names.forEach((name, index) => {
      expect(within(table).getByRole('rowgroup', { name })).toBe(groups[index]);
    });
    expect(screen.getByRole('region', { name: tableRegionLabel(planTitle(YEAR)) })).toHaveAttribute(
      'tabindex',
      '0',
    );
  });

  it('shows a decimals error and keeps totals unchanged', async () => {
    const { user } = await renderBudget();
    await addCategory(user, 'income', 'Wpływ A');
    await openYearEditor(user);

    const input = await typeCell(user, 'Wpływ A', 2, '12,345', '{Enter}');

    expect(await screen.findByText(texts.validation.tooManyDecimals)).toBeInTheDocument();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    const income = screen.getByRole('rowgroup', { name: 'Wpływy' });
    expect(lastCellText(income, 'Wpływ A')).toBe('0,00 zł');
  });

  it('switches years and keeps values per year', async () => {
    const { user } = await renderBudget();
    await addCategory(user, 'income', 'Wpływ A');
    await openYearEditor(user);
    await typeCell(user, 'Wpływ A', 0, '100');
    const income = await screen.findByRole('rowgroup', { name: 'Wpływy' });
    await expect.poll(() => lastCellText(income, 'Wpływ A')).toBe('100,00 zł');

    await user.click(screen.getByRole('button', { name: budgetTexts.nextYear }));
    const nextInput = await screen.findByLabelText(planCellLabel('Wpływ A', 0, YEAR + 1));
    expect(nextInput).toHaveValue('');

    await user.click(screen.getByRole('button', { name: budgetTexts.previousYear }));
    expect(await screen.findByLabelText(planCellLabel('Wpływ A', 0, YEAR))).toHaveValue('100,00');
  });

  it('opens on the current month as a preview and steps through months', async () => {
    const { user } = await renderBudget();
    await addCategory(user, 'income', 'Wpływ A');
    await openPlan(user);

    const now = new Date();
    const current = `${YEAR}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const table = await screen.findByRole('table', { name: planMonthTitle(current) });
    expect(within(table).queryByRole('textbox')).toBeNull();
    expect(within(table).getAllByRole('columnheader', { name: /^[a-zź]{3}$/ })).toHaveLength(3);

    await user.click(screen.getByRole('button', { name: budgetTexts.planModeEdit }));
    await typeCell(user, 'Wpływ A', now.getMonth(), '100', '{Enter}');
    const income = screen.getByRole('rowgroup', { name: 'Wpływy' });
    await expect.poll(() => lastCellText(income, budgetTexts.planSectionTotal)).toBe('100,00 zł');

    await user.click(screen.getByRole('button', { name: budgetTexts.nextMonth }));
    const next = addMonths(current, 1);
    await screen.findByRole('table', { name: planMonthTitle(next) });
    expect(
      await screen.findByLabelText(
        planCellLabel('Wpływ A', Number(next.slice(5)) - 1, Number(next.slice(0, 4))),
      ),
    ).toHaveValue('');
    await user.click(screen.getByRole('button', { name: budgetTexts.previousMonth }));
    expect(
      await screen.findByLabelText(planCellLabel('Wpływ A', now.getMonth(), YEAR)),
    ).toHaveValue('100,00');
  });

  it('stops at January of the start year', async () => {
    const { user } = await renderBudget();
    await addCategory(user, 'income', 'Wpływ A');
    await openPlan(user);
    await screen.findByRole('table');

    const previous = () => screen.getByRole('button', { name: budgetTexts.previousMonth });
    for (let index = new Date().getMonth(); index > 0; index -= 1) {
      expect(previous()).toBeEnabled();
      await user.click(previous());
    }
    await screen.findByRole('table', { name: planMonthTitle(`${YEAR}-01`) });
    expect(previous()).toBeDisabled();

    await user.click(screen.getByRole('button', { name: budgetTexts.planRangeYear }));
    expect(screen.getByRole('button', { name: budgetTexts.previousYear })).toBeDisabled();
  });

  it('keeps the whole year one tap away, without fields in the preview', async () => {
    const { user } = await renderBudget();
    await addCategory(user, 'income', 'Wpływ A');
    await openYearEditor(user);
    await typeCell(user, 'Wpływ A', 0, '100', '{Enter}');
    const income = await screen.findByRole('rowgroup', { name: 'Wpływy' });
    await expect.poll(() => lastCellText(income, 'Wpływ A')).toBe('100,00 zł');

    await user.click(screen.getByRole('button', { name: budgetTexts.planModeView }));
    expect(screen.queryByRole('textbox')).toBeNull();
    const cells = rowCells(screen.getByRole('rowgroup', { name: 'Wpływy' }), 'Wpływ A');
    expect(cells).toHaveLength(13);
    expect(norm(cells[0]!.textContent)).toBe('100,00 zł');

    await user.click(screen.getByRole('button', { name: budgetTexts.planRangeMonth }));
    expect(
      rowCells(await screen.findByRole('rowgroup', { name: 'Wpływy' }), 'Wpływ A'),
    ).toHaveLength(1);
  });

  it('proposes the next year, keeps amounts entered there and opens the saved year', async () => {
    const { user } = await renderBudget();
    await addCategory(user, 'income', 'Wpływ A');
    await addCategory(user, 'expense', 'Wydatek B');
    await openPlan(user);
    await screen.findByRole('table');
    expect(screen.queryByRole('button', { name: planProposalOpenButton(YEAR + 1) })).toBeNull();

    await openYearEditor(user);
    await typeCell(user, 'Wpływ A', 0, '1000');
    await typeCell(user, 'Wydatek B', 0, '200');
    await typeCell(user, 'Wydatek B', 1, '200');
    await user.click(screen.getByRole('button', { name: budgetTexts.nextYear }));
    const kept = await screen.findByLabelText(planCellLabel('Wydatek B', 0, YEAR + 1));
    await user.type(kept, '50{Tab}');
    await expect
      .poll(() => lastCellText(screen.getByRole('rowgroup', { name: 'Wydatki' }), 'Wydatek B'))
      .toBe('50,00 zł');
    await user.click(screen.getByRole('button', { name: budgetTexts.previousYear }));

    await user.click(await screen.findByRole('button', { name: planProposalOpenButton(YEAR + 1) }));
    const panel = await screen.findByRole('region', { name: planProposalTitle(YEAR + 1) });
    const table = within(panel).getByRole('table');
    const save = within(panel).getByRole('button', { name: planProposalSaveButton(YEAR + 1) });
    const income = within(panel).getByLabelText('Wpływy', { selector: 'input' });
    await user.clear(income);
    await user.type(income, '3,5');
    await user.type(within(panel).getByLabelText(planProposalRateLabel('Wydatek B')), '-10');
    expect(lastCellText(table, 'Wpływ A')).toBe('1035,00 zł');
    expect(lastCellText(table, 'Wydatek B')).toBe('230,00 zł');
    expect(lastCellText(table, budgetTexts.planToBeAllocated)).toBe('805,00 zł');
    expect(within(panel).getByLabelText(planProposalReplaceLabel(YEAR + 1, 1))).not.toBeChecked();

    await user.type(income, 'x');
    expect(within(panel).getByText(planProposalTexts.invalidRate)).toBeInTheDocument();
    expect(save).toBeDisabled();
    await user.type(income, '{Backspace}');

    await user.click(save);
    const saved = await screen.findByRole('table', { name: planTitle(YEAR + 1) });
    expect(lastCellText(saved, 'Wpływ A')).toBe('1035,00 zł');
    expect(lastCellText(saved, 'Wydatek B')).toBe('230,00 zł');
    expect(lastCellText(saved, budgetTexts.planToBeAllocated)).toBe('805,00 zł');
  });

  it('proposes from actuals of finished months and the plan elsewhere', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(YEAR, 2, 15, 12) });
    const { user } = await renderBudget();
    await addCategory(user, 'expense', 'Wydatek B');
    await openYearEditor(user);
    for (const month of [0, 1, 2]) {
      await typeCell(user, 'Wydatek B', month, '100');
    }
    const openButton = () =>
      screen.findByRole('button', { name: planProposalOpenButton(YEAR + 1) });
    await user.click(await openButton());
    expect(screen.getByText(planProposalTexts.actualUnavailable)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: planProposalTexts.sourceActual })).toBeNull();

    await user.click(screen.getByRole('button', { name: texts.cancelButton }));
    await user.click(screen.getByRole('button', { name: budgetTexts.tabTransactions }));
    await user.click(await screen.findByRole('button', { name: budgetTexts.txAdd }));
    const form = screen.getByRole('group', { name: budgetTexts.txFormAddLegend });
    await user.click(within(form).getByLabelText(budgetTexts.kindSingular.expense));
    fireEvent.change(within(form).getByLabelText(budgetTexts.txDateLabel), {
      target: { value: `${YEAR}-01-10` },
    });
    await user.selectOptions(within(form).getByLabelText(budgetTexts.txCategoryLabel), 'Wydatek B');
    await user.type(within(form).getByLabelText(budgetTexts.txAmountLabel), '150');
    await user.click(within(form).getByRole('button', { name: texts.saveButton }));
    await expect.poll(() => document.querySelectorAll('.transaction-item').length).toBe(1);

    await openPlan(user);
    await user.click(await openButton());
    const panel = await screen.findByRole('region', { name: planProposalTitle(YEAR + 1) });
    const table = within(panel).getByRole('table');
    expect(lastCellText(table, 'Wydatek B')).toBe('300,00 zł');
    await user.click(within(panel).getByRole('button', { name: planProposalTexts.sourceActual }));
    expect(lastCellText(table, 'Wydatek B')).toBe('350,00 zł');
    expect(within(panel).getByText('Z wykonania: styczeń.')).toBeInTheDocument();

    await user.type(within(panel).getByLabelText(planProposalRateLabel('Wydatek B')), '10');
    await user.click(within(panel).getByRole('button', { name: planProposalSaveButton(YEAR + 1) }));
    const saved = await screen.findByRole('table', { name: planTitle(YEAR + 1) });
    expect(
      rowCells(saved, 'Wydatek B')
        .slice(0, 4)
        .map((cell) => norm(cell.textContent)),
    ).toEqual(['165,00 zł', '110,00 zł', '110,00 zł', '0,00 zł']);
  });

  it('returns from the proposal without changes and focuses its button', async () => {
    const { user } = await renderBudget();
    await addCategory(user, 'income', 'Wpływ A');
    await openYearEditor(user);
    await typeCell(user, 'Wpływ A', 0, '100');
    const open = () => screen.findByRole('button', { name: planProposalOpenButton(YEAR + 1) });
    await user.click(await open());
    expect(screen.getByRole('heading', { name: planProposalTitle(YEAR + 1) })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: texts.cancelButton }));
    expect(await open()).toHaveFocus();
    await user.click(screen.getByRole('button', { name: budgetTexts.nextYear }));
    expect(await screen.findByLabelText(planCellLabel('Wpływ A', 0, YEAR + 1))).toHaveValue('');
  });

  it('shows an archived category with an entry as read-only', async () => {
    const { user } = await renderBudget();
    await addCategory(user, 'expense', 'Wydatek B');
    await openYearEditor(user);
    await typeCell(user, 'Wydatek B', 4, '50');
    const expense = await screen.findByRole('rowgroup', { name: 'Wydatki' });
    await expect.poll(() => lastCellText(expense, 'Wydatek B')).toBe('50,00 zł');

    await user.click(screen.getByRole('button', { name: budgetTexts.tabCategories }));
    await user.click(
      await screen.findByRole('button', { name: budgetActionLabel('archive', 'Wydatek B') }),
    );
    await screen.findByText(`${budgetTexts.archivedTitle} (1)`);
    await openYearEditor(user);

    const archivedInput = await screen.findByLabelText(planCellLabel('Wydatek B', 4, YEAR));
    expect(archivedInput).toHaveAttribute('readonly');
    expect(
      screen.getByRole('rowheader', { name: `Wydatek B ${budgetTexts.planArchivedSuffix}` }),
    ).toBeInTheDocument();
  });
});

describe('PlanCell', () => {
  afterEach(() => {
    cleanup();
  });

  it('saves once for Enter followed by blur without changes', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn(async () => true);
    render(<PlanCell label="Komórka" amountMinor={0} onSave={onSave} />);

    const input = screen.getByLabelText('Komórka');
    await user.type(input, '12,5{Enter}');
    await user.tab();

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith(1250);
  });

  it('restores the saved value on Escape without saving', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn(async () => true);
    render(<PlanCell label="Komórka" amountMinor={10_000} onSave={onSave} />);

    const input = screen.getByLabelText('Komórka');
    expect(input).toHaveValue('100,00');
    await user.clear(input);
    await user.type(input, '7{Escape}');

    expect(input).toHaveValue('100,00');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('does not save when the text did not change and saves 0 for an emptied field', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn(async () => true);
    render(<PlanCell label="Komórka" amountMinor={10_000} onSave={onSave} />);

    const input = screen.getByLabelText('Komórka');
    await user.click(input);
    await user.tab();
    expect(onSave).not.toHaveBeenCalled();

    await user.clear(input);
    await user.tab();
    expect(onSave).toHaveBeenCalledWith(0);
  });

  it('rejects a negative amount without saving', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn(async () => true);
    render(<PlanCell label="Komórka" amountMinor={0} onSave={onSave} />);

    await user.type(screen.getByLabelText('Komórka'), '-5{Enter}');

    expect(await screen.findByText(texts.validation.invalidAmount)).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });
});
