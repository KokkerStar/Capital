import 'fake-indexeddb/auto';
import { cleanup, render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './App';
import {
  budgetActionLabel,
  budgetTexts,
  categoryInUseText,
  deleteQuestion,
  importTexts,
  planCellLabel,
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

describe('BudgetScreen (via App)', () => {
  const createdDbs: string[] = [];

  afterEach(async () => {
    cleanup();
    while (createdDbs.length > 0) {
      await deleteDb(createdDbs.pop()!);
    }
  });

  async function renderBudget(dbName = `capital-test-${crypto.randomUUID()}`) {
    const user = userEvent.setup();
    if (!createdDbs.includes(dbName)) {
      createdDbs.push(dbName);
    }
    const view = render(<App dbName={dbName} />);
    await screen.findByRole('heading', { level: 2, name: texts.dashboardTitle });
    await user.click(screen.getByRole('button', { name: texts.navBudget }));
    await screen.findByRole('heading', { level: 2, name: budgetTexts.title });
    await user.click(screen.getByRole('button', { name: budgetTexts.tabCategories }));
    return { user, dbName, view };
  }

  function kindSection(kind: 'income' | 'expense' | 'savings'): HTMLElement {
    return screen.getByRole('region', { name: budgetTexts.kindTitles[kind] });
  }

  async function addCategory(
    user: ReturnType<typeof userEvent.setup>,
    kind: 'income' | 'expense' | 'savings',
    name: string,
  ): Promise<void> {
    const section = kindSection(kind);
    const input = within(section).getByLabelText(budgetTexts.newCategoryLabel);
    await user.clear(input);
    if (name.length > 0) {
      await user.type(input, name);
    }
    await user.click(within(section).getByRole('button', { name: budgetTexts.addButton }));
  }

  function namesIn(kind: 'income' | 'expense' | 'savings'): string[] {
    return Array.from(kindSection(kind).querySelectorAll('.budget-category-name')).map(
      (el) => el.textContent ?? '',
    );
  }

  it('opens Pulpit by default and lists the tabs in order', async () => {
    const user = userEvent.setup();
    const dbName = `capital-test-${crypto.randomUUID()}`;
    createdDbs.push(dbName);
    render(<App dbName={dbName} />);
    await screen.findByRole('heading', { level: 2, name: texts.dashboardTitle });
    await user.click(screen.getByRole('button', { name: texts.navBudget }));

    const tabs = await screen.findByRole('group', { name: budgetTexts.tabsLabel });
    expect(within(tabs).getByRole('button', { name: budgetTexts.tabDashboard })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(
      within(await screen.findByRole('group', { name: budgetTexts.tabsLabel }))
        .getAllByRole('button', { pressed: undefined })
        .filter((b) => b.hasAttribute('aria-pressed'))
        .map((b) => b.textContent),
    ).toEqual([
      budgetTexts.tabDashboard,
      budgetTexts.tabCategories,
      budgetTexts.tabPlan,
      budgetTexts.tabTransactions,
      importTexts.tab,
      budgetTexts.tabSettings,
    ]);
  });

  it('shows the Budżet heading, the active Kategorie tab and three empty sections', async () => {
    await renderBudget();

    expect(await screen.findByRole('button', { name: budgetTexts.tabCategories })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: budgetTexts.tabSettings })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(
      within(await screen.findByRole('group', { name: budgetTexts.tabsLabel }))
        .getAllByRole('button', { pressed: undefined })
        .filter((b) => b.hasAttribute('aria-pressed'))
        .map((b) => b.textContent),
    ).toEqual([
      budgetTexts.tabDashboard,
      budgetTexts.tabCategories,
      budgetTexts.tabPlan,
      budgetTexts.tabTransactions,
      importTexts.tab,
      budgetTexts.tabSettings,
    ]);
    const headings = (await screen.findAllByRole('heading', { level: 3 })).map(
      (h) => h.textContent,
    );
    expect(headings).toEqual(['Wpływy', 'Wydatki', 'Oszczędności']);
    expect(screen.getAllByText(budgetTexts.emptyKind)).toHaveLength(3);
  });

  it('adds a category to its section and clears the field', async () => {
    const { user } = await renderBudget();
    await screen.findAllByRole('heading', { level: 3 });

    await addCategory(user, 'expense', 'Wydatek B');

    expect(await within(kindSection('expense')).findByText('Wydatek B')).toBeInTheDocument();
    expect(within(kindSection('expense')).getByLabelText(budgetTexts.newCategoryLabel)).toHaveValue(
      '',
    );
    expect(within(kindSection('income')).getByText(budgetTexts.emptyKind)).toBeInTheDocument();
  });

  it('shows field errors for an empty name and for a duplicate', async () => {
    const { user } = await renderBudget();
    await screen.findAllByRole('heading', { level: 3 });

    await addCategory(user, 'expense', '');
    expect(await within(kindSection('expense')).findByText('Podaj nazwę.')).toBeInTheDocument();

    await addCategory(user, 'expense', 'Wydatek B');
    await within(kindSection('expense')).findByText('Wydatek B');
    await addCategory(user, 'expense', 'wydatek b');
    expect(
      await within(kindSection('expense')).findByText('Taka kategoria już istnieje w tej grupie.'),
    ).toBeInTheDocument();
    expect(namesIn('expense')).toEqual(['Wydatek B']);
  });

  it('renames a category through Zmień nazwę', async () => {
    const { user } = await renderBudget();
    await screen.findAllByRole('heading', { level: 3 });
    await addCategory(user, 'income', 'Wpływ A');
    await within(kindSection('income')).findByText('Wpływ A');

    await user.click(screen.getByRole('button', { name: budgetActionLabel('rename', 'Wpływ A') }));
    const input = within(kindSection('income')).getByLabelText(budgetTexts.categoryNameLabel);
    await user.clear(input);
    await user.type(input, 'Wpływ Z');
    await user.click(within(kindSection('income')).getByRole('button', { name: texts.saveButton }));

    expect(await within(kindSection('income')).findByText('Wpływ Z')).toBeInTheDocument();
    expect(within(kindSection('income')).queryByText('Wpływ A')).not.toBeInTheDocument();
  });

  it('moves the second category up and disables W górę for the first', async () => {
    const { user } = await renderBudget();
    await screen.findAllByRole('heading', { level: 3 });
    await addCategory(user, 'expense', 'Wydatek B');
    await within(kindSection('expense')).findByText('Wydatek B');
    await addCategory(user, 'expense', 'Wydatek C');
    await within(kindSection('expense')).findByText('Wydatek C');

    expect(
      screen.getByRole('button', { name: budgetActionLabel('up', 'Wydatek B') }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: budgetActionLabel('down', 'Wydatek C') }),
    ).toBeDisabled();

    await user.click(screen.getByRole('button', { name: budgetActionLabel('up', 'Wydatek C') }));

    await screen.findByRole('button', { name: budgetActionLabel('up', 'Wydatek C') });
    await expect.poll(() => namesIn('expense')).toEqual(['Wydatek C', 'Wydatek B']);
    expect(
      screen.getByRole('button', { name: budgetActionLabel('up', 'Wydatek C') }),
    ).toBeDisabled();
    // Użyta strzałka jest nieaktywna, więc fokus przechodzi na przeciwną (D27).
    expect(
      screen.getByRole('button', { name: budgetActionLabel('down', 'Wydatek C') }),
    ).toHaveFocus();
  });

  it('shows category actions as icons with short titles', async () => {
    const { user } = await renderBudget();
    await screen.findAllByRole('heading', { level: 3 });
    await addCategory(user, 'expense', 'Wydatek B');
    await within(kindSection('expense')).findByText('Wydatek B');

    const actions = [
      ['rename', budgetTexts.renameButton],
      ['up', budgetTexts.moveUpButton],
      ['down', budgetTexts.moveDownButton],
      ['archive', texts.archiveButton],
    ] as const;
    for (const [action, title] of actions) {
      const button = screen.getByRole('button', { name: budgetActionLabel(action, 'Wydatek B') });
      expect(button).toHaveAttribute('title', title);
      expect(button).toHaveTextContent('');
    }
  });

  it('archives a category, lists it under Zarchiwizowane and restores it', async () => {
    const { user } = await renderBudget();
    await screen.findAllByRole('heading', { level: 3 });
    await addCategory(user, 'savings', 'Oszczędność C');
    await within(kindSection('savings')).findByText('Oszczędność C');

    await user.click(
      screen.getByRole('button', { name: budgetActionLabel('archive', 'Oszczędność C') }),
    );
    expect(
      await within(kindSection('savings')).findByText(budgetTexts.emptyKind),
    ).toBeInTheDocument();

    await user.click(screen.getByText(`${budgetTexts.archivedTitle} (1)`));
    await user.click(
      screen.getByRole('button', { name: budgetActionLabel('restore', 'Oszczędność C') }),
    );

    expect(await within(kindSection('savings')).findByText('Oszczędność C')).toBeInTheDocument();
    expect(screen.queryByText(`${budgetTexts.archivedTitle} (1)`)).not.toBeInTheDocument();
  });

  it('shows default settings derived from today', async () => {
    const { user } = await renderBudget();
    await user.click(screen.getByRole('button', { name: budgetTexts.tabSettings }));

    const year = await screen.findByLabelText(budgetTexts.startYearLabel);
    expect(year).toHaveValue(new Date().getFullYear());
    expect(screen.getByLabelText(budgetTexts.shiftEnabledLabel)).not.toBeChecked();
    const day = screen.getByLabelText(budgetTexts.shiftFromDayLabel);
    expect(day).toBeDisabled();
    expect(day).toHaveValue(25);
    expect(screen.getByLabelText(budgetTexts.savingsRateAllocated)).toBeChecked();
  });

  it('saves settings and shows them again after remounting', async () => {
    const { user, dbName, view } = await renderBudget();
    await user.click(screen.getByRole('button', { name: budgetTexts.tabSettings }));

    const year = await screen.findByLabelText(budgetTexts.startYearLabel);
    await user.clear(year);
    await user.type(year, '2025');
    await user.click(screen.getByLabelText(budgetTexts.shiftEnabledLabel));
    const day = screen.getByLabelText(budgetTexts.shiftFromDayLabel);
    await user.clear(day);
    await user.type(day, '26');
    await user.click(screen.getByLabelText(budgetTexts.savingsRateNotSpent));
    await user.click(screen.getByRole('button', { name: texts.saveButton }));

    expect(await screen.findByText(budgetTexts.settingsSaved)).toBeInTheDocument();

    view.unmount();
    const again = await renderBudget(dbName);
    await again.user.click(screen.getByRole('button', { name: budgetTexts.tabSettings }));

    expect(await screen.findByLabelText(budgetTexts.startYearLabel)).toHaveValue(2025);
    expect(screen.getByLabelText(budgetTexts.shiftEnabledLabel)).toBeChecked();
    expect(screen.getByLabelText(budgetTexts.shiftFromDayLabel)).toHaveValue(26);
    expect(screen.getByLabelText(budgetTexts.savingsRateNotSpent)).toBeChecked();
  });

  it('rejects year 1999 with an out-of-range message and saves nothing', async () => {
    const { user, dbName, view } = await renderBudget();
    await user.click(screen.getByRole('button', { name: budgetTexts.tabSettings }));

    const year = await screen.findByLabelText(budgetTexts.startYearLabel);
    await user.clear(year);
    await user.type(year, '1999');
    await user.click(screen.getByRole('button', { name: texts.saveButton }));

    expect(await screen.findByText(budgetTexts.errors.outOfRange)).toBeInTheDocument();
    expect(screen.queryByText(budgetTexts.settingsSaved)).not.toBeInTheDocument();

    view.unmount();
    const again = await renderBudget(dbName);
    await again.user.click(screen.getByRole('button', { name: budgetTexts.tabSettings }));
    expect(await screen.findByLabelText(budgetTexts.startYearLabel)).toHaveValue(
      new Date().getFullYear(),
    );
  });

  it('keeps the save status mounted, empty and unstyled until something is saved', async () => {
    const { user } = await renderBudget();
    await user.click(screen.getByRole('button', { name: budgetTexts.tabSettings }));
    const year = await screen.findByLabelText(budgetTexts.startYearLabel);

    const status = screen.getByRole('status');
    expect(status).toBeEmptyDOMElement();
    expect(status).not.toHaveClass('status-message');

    await user.click(screen.getByRole('button', { name: texts.saveButton }));
    await waitFor(() => expect(status).toHaveTextContent(budgetTexts.settingsSaved));

    await user.type(year, '1');
    expect(status).toBeInTheDocument();
    expect(status).toBeEmptyDOMElement();
  });

  it('groups late income and savings rate settings', async () => {
    const { user } = await renderBudget();
    await user.click(screen.getByRole('button', { name: budgetTexts.tabSettings }));

    const shift = await screen.findByRole('group', { name: budgetTexts.shiftLegend });
    expect(within(shift).getByLabelText(budgetTexts.shiftFromDayLabel)).toBeInTheDocument();
    const rate = screen.getByRole('group', { name: budgetTexts.savingsRateLegend });
    expect(within(rate).getAllByRole('radio')).toHaveLength(2);
  });

  it('restores the last saved day when the shift is turned off with an invalid day', async () => {
    const { user } = await renderBudget();
    await user.click(screen.getByRole('button', { name: budgetTexts.tabSettings }));
    const toggle = await screen.findByLabelText(budgetTexts.shiftEnabledLabel);
    const day = screen.getByLabelText(budgetTexts.shiftFromDayLabel);

    await user.click(toggle);
    await user.clear(day);
    await user.type(day, '20');
    await user.click(screen.getByRole('button', { name: texts.saveButton }));
    await screen.findByText(budgetTexts.settingsSaved);

    await user.clear(day);
    await user.type(day, '99');
    await user.click(screen.getByRole('button', { name: texts.saveButton }));
    await screen.findByText(budgetTexts.errors.outOfRange);

    await user.click(toggle);
    expect(day).toHaveValue(20);
    expect(screen.queryByText(budgetTexts.errors.outOfRange)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: texts.saveButton }));
    expect(await screen.findByText(budgetTexts.settingsSaved)).toBeInTheDocument();
  });

  describe('deletion (T25)', () => {
    const trash = (name: string) =>
      screen.getByRole('button', { name: budgetActionLabel('delete', name) });

    async function addExpense(user: ReturnType<typeof userEvent.setup>, name: string) {
      await screen.findAllByRole('heading', { level: 3 });
      await addCategory(user, 'expense', name);
      await within(kindSection('expense')).findByText(name);
    }

    async function setPlan(user: ReturnType<typeof userEvent.setup>, name: string) {
      await user.click(screen.getByRole('button', { name: budgetTexts.tabPlan }));
      await user.click(await screen.findByRole('button', { name: budgetTexts.planModeEdit }));
      const cell = planCellLabel(name, new Date().getMonth(), new Date().getFullYear());
      await user.type(await screen.findByLabelText(cell), '100{Enter}');
      await screen.findAllByText(/^100,00/);
      await user.click(screen.getByRole('button', { name: budgetTexts.tabCategories }));
      await screen.findAllByRole('heading', { level: 3 });
    }

    async function addTransaction(user: ReturnType<typeof userEvent.setup>, name: string) {
      await user.click(screen.getByRole('button', { name: budgetTexts.tabTransactions }));
      await user.click(await screen.findByRole('button', { name: budgetTexts.txAdd }));
      await user.selectOptions(
        within(screen.getByRole('group', { name: budgetTexts.txFormAddLegend })).getByLabelText(
          budgetTexts.txCategoryLabel,
        ),
        name,
      );
      await user.type(screen.getByLabelText(budgetTexts.txAmountLabel), '10');
      await user.click(screen.getByRole('button', { name: texts.saveButton }));
      await screen.findByRole('list', { name: budgetTexts.txListLabel });
      await user.click(screen.getByRole('button', { name: budgetTexts.tabCategories }));
      await screen.findAllByRole('heading', { level: 3 });
    }

    it('deletes after confirmation and focuses the group heading', async () => {
      const { user } = await renderBudget();
      await addExpense(user, 'Wydatek B');
      await user.click(trash('Wydatek B'));

      expect(await screen.findByText(deleteQuestion('Wydatek B'))).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: texts.confirmDeleteButton }));
      await expect.poll(() => namesIn('expense')).toEqual([]);
      expect(screen.queryByRole('alert')).toBeNull();
      // Wiersz znika przy odświeżeniu danych, chwilę przed przeniesieniem fokusu.
      await waitFor(() =>
        expect(within(kindSection('expense')).getByRole('heading', { level: 3 })).toHaveFocus(),
      );
    });

    it('deletes one category on a double tap', async () => {
      const { user } = await renderBudget();
      await addExpense(user, 'Wydatek B');
      await addExpense(user, 'Wydatek C');
      await user.click(trash('Wydatek B'));

      // Fokusu nie sprawdzamy: drugie dotknięcie trafia już obok przycisku i go zdejmuje.
      await user.dblClick(await screen.findByRole('button', { name: texts.confirmDeleteButton }));
      await expect.poll(() => namesIn('expense')).toEqual(['Wydatek C']);
      expect(screen.queryByRole('alert')).toBeNull();
    });

    it('keeps the row on Anuluj and Escape and returns focus to the bin', async () => {
      const { user } = await renderBudget();
      await addExpense(user, 'Wydatek B');

      await user.click(trash('Wydatek B'));
      const cancel = await screen.findByRole('button', { name: texts.cancelButton });
      expect(cancel).toHaveFocus();
      await user.click(cancel);
      expect(trash('Wydatek B')).toHaveFocus();

      await user.click(trash('Wydatek B'));
      await screen.findByRole('button', { name: texts.cancelButton });
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('button', { name: texts.confirmDeleteButton })).toBeNull();
      expect(trash('Wydatek B')).toHaveFocus();
      expect(namesIn('expense')).toEqual(['Wydatek B']);
    });

    it('shows one panel at a time', async () => {
      const { user } = await renderBudget();
      await addExpense(user, 'Wydatek B');
      await addExpense(user, 'Wydatek C');
      await user.click(trash('Wydatek B'));
      await screen.findByText(deleteQuestion('Wydatek B'));
      await user.click(trash('Wydatek C'));
      await screen.findByText(deleteQuestion('Wydatek C'));
      expect(screen.queryByText(deleteQuestion('Wydatek B'))).toBeNull();
    });

    it('mentions plan entries that will be deleted too', async () => {
      const { user } = await renderBudget();
      await addExpense(user, 'Wydatek B');
      await setPlan(user, 'Wydatek B');
      await user.click(trash('Wydatek B'));
      expect(await screen.findByText(/Usunie też 1 wpis planu\./)).toBeInTheDocument();
    });

    it('explains why a category with transactions stays and archives it instead', async () => {
      const { user } = await renderBudget();
      await addExpense(user, 'Wydatek B');
      await addTransaction(user, 'Wydatek B');

      await user.click(trash('Wydatek B'));
      expect(await screen.findByText(categoryInUseText(1))).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: texts.confirmDeleteButton })).toBeNull();
      await user.click(screen.getByRole('button', { name: texts.archiveButton }));

      await user.click(await screen.findByText(`${budgetTexts.archivedTitle} (1)`));
      await user.click(trash('Wydatek B'));
      expect(await screen.findByRole('button', { name: texts.closeButton })).toHaveFocus();
      expect(screen.queryByRole('button', { name: texts.archiveButton })).toBeNull();
    });

    it('deletes an unused category from the archive', async () => {
      const { user } = await renderBudget();
      await addExpense(user, 'Wydatek B');
      await user.click(
        screen.getByRole('button', { name: budgetActionLabel('archive', 'Wydatek B') }),
      );
      await user.click(await screen.findByText(`${budgetTexts.archivedTitle} (1)`));
      await user.click(trash('Wydatek B'));
      await user.click(await screen.findByRole('button', { name: texts.confirmDeleteButton }));
      await expect.poll(() => screen.queryByText('Wydatek B', { exact: false })).toBeNull();
      await waitFor(() =>
        expect(within(kindSection('expense')).getByRole('heading', { level: 3 })).toHaveFocus(),
      );
    });
  });

  describe('capital link (T16)', () => {
    async function addHolding(
      user: ReturnType<typeof userEvent.setup>,
      className: string,
      name: string,
    ) {
      await user.click(screen.getByRole('button', { name: texts.navClasses }));
      const section = await screen.findByRole('region', { name: className });
      await user.type(within(section).getByLabelText(texts.holdingNameLabel), name);
      await user.click(within(section).getByRole('button', { name: texts.addHoldingButton }));
      await within(section).findByText(name);
      await user.click(screen.getByRole('button', { name: texts.navBudget }));
      await user.click(await screen.findByRole('button', { name: budgetTexts.tabCategories }));
      await screen.findAllByRole('heading', { level: 3 });
    }

    function linkButton(name: string) {
      return screen.getByRole('button', { name: `${budgetTexts.linkActionLabel}: ${name}` });
    }

    it('links a savings category to a holding and clears it with Brak', async () => {
      const { user } = await renderBudget();
      await addHolding(user, 'Akcje', 'Pozycja A');
      await addCategory(user, 'savings', 'Oszczędność C');
      const section = kindSection('savings');
      await within(section).findByText('Oszczędność C');
      expect(within(section).getByText(budgetTexts.linkNone)).toBeInTheDocument();

      await user.click(linkButton('Oszczędność C'));
      await user.selectOptions(
        within(section).getByLabelText(budgetTexts.linkLabel),
        'Pozycja A (Akcje)',
      );
      await user.click(within(section).getByRole('button', { name: texts.saveButton }));
      expect(
        await within(section).findByText(`${budgetTexts.linkPrefix} Pozycja A (Akcje)`),
      ).toBeInTheDocument();

      await user.click(linkButton('Oszczędność C'));
      await user.selectOptions(
        within(section).getByLabelText(budgetTexts.linkLabel),
        budgetTexts.linkNoneOption,
      );
      await user.click(within(section).getByRole('button', { name: texts.saveButton }));
      expect(await within(section).findByText(budgetTexts.linkNone)).toBeInTheDocument();
    });

    it('offers no link button for income and expense categories', async () => {
      const { user } = await renderBudget();
      await addCategory(user, 'income', 'Wpływ A');
      await addCategory(user, 'expense', 'Wydatek B');
      await within(kindSection('expense')).findByText('Wydatek B');

      expect(
        screen.queryByRole('button', { name: new RegExp(budgetTexts.linkActionLabel) }),
      ).toBeNull();
      expect(screen.queryByText(budgetTexts.linkNone)).toBeNull();
    });

    it('closes the link editor on Escape without changes', async () => {
      const { user } = await renderBudget();
      await addCategory(user, 'savings', 'Oszczędność C');
      const section = kindSection('savings');
      await within(section).findByText('Oszczędność C');

      await user.click(linkButton('Oszczędność C'));
      await user.selectOptions(within(section).getByLabelText(budgetTexts.linkLabel), 'Akcje');
      await user.keyboard('{Escape}');

      expect(within(section).queryByLabelText(budgetTexts.linkLabel)).toBeNull();
      expect(within(section).getByText(budgetTexts.linkNone)).toBeInTheDocument();
    });
  });
});
