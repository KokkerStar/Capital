import 'fake-indexeddb/auto';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CapitalService } from '../app';
import { App } from './App';
import {
  assetClassInUseText,
  budgetTexts,
  deleteQuestion,
  holdingInUseText,
  holdingValuationsLabel,
  itemLabel,
  texts,
} from './texts';

const { serviceOverrides, listValuationsSpy } = vi.hoisted(() => ({
  serviceOverrides: {
    current: {} as Partial<CapitalService>,
  },
  listValuationsSpy: vi.fn(),
}));

vi.mock('../app/capitalService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../app/capitalService')>();
  return {
    ...actual,
    createCapitalService: (...args: Parameters<typeof actual.createCapitalService>) => {
      const base = actual.createCapitalService(...args);
      return {
        ...base,
        listValuations: (...callArgs: Parameters<CapitalService['listValuations']>) => {
          listValuationsSpy(...callArgs);
          return base.listValuations(...callArgs);
        },
        setAssetClassArchived: (
          ...callArgs: Parameters<CapitalService['setAssetClassArchived']>
        ) =>
          serviceOverrides.current.setAssetClassArchived
            ? serviceOverrides.current.setAssetClassArchived(...callArgs)
            : base.setAssetClassArchived(...callArgs),
        updateHolding: (...callArgs: Parameters<CapitalService['updateHolding']>) =>
          serviceOverrides.current.updateHolding
            ? serviceOverrides.current.updateHolding(...callArgs)
            : base.updateHolding(...callArgs),
      };
    },
  };
});

function deleteDb(name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve();
  });
}

describe('ClassesScreen', () => {
  const createdDbs: string[] = [];

  function nextDbName(): string {
    const name = `capital-test-${crypto.randomUUID()}`;
    createdDbs.push(name);
    return name;
  }

  afterEach(async () => {
    serviceOverrides.current = {};
    cleanup();
    while (createdDbs.length > 0) {
      const name = createdDbs.pop()!;
      await deleteDb(name);
    }
  });

  async function renderClassesView(
    user: ReturnType<typeof userEvent.setup>,
    dbName: string,
  ): Promise<ReturnType<typeof render>> {
    const view = render(<App dbName={dbName} />);
    await user.click(screen.getByRole('button', { name: texts.navClasses }));
    return view;
  }

  it('renders 4 default asset classes on start with proper heading hierarchy', async () => {
    const user = userEvent.setup();
    await renderClassesView(user, nextDbName());

    expect(await screen.findByRole('heading', { level: 3, name: 'Akcje' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Obligacje' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Krypto' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Gotówka' })).toBeInTheDocument();

    const h2s = screen.getAllByRole('heading', { level: 2 });
    expect(h2s).toHaveLength(1);
    expect(h2s[0]).toHaveTextContent(texts.classesSectionTitle);
  });

  it('adds a new asset class, clears input, and returns focus to name field', async () => {
    const user = userEvent.setup();
    await renderClassesView(user, nextDbName());
    await screen.findByRole('heading', { level: 3, name: 'Akcje' });

    const nameInput = screen.getByLabelText(texts.classNameLabel);
    await user.type(nameInput, 'ETF');
    await user.click(screen.getByRole('button', { name: texts.addClassButton }));

    expect(await screen.findByRole('heading', { level: 3, name: 'ETF' })).toBeInTheDocument();
    expect(nameInput).toHaveValue('');
    expect(nameInput).toHaveFocus();
  });

  it('shows validation error linked with aria-describedby when adding class with empty name', async () => {
    const user = userEvent.setup();
    await renderClassesView(user, nextDbName());
    await screen.findByRole('heading', { level: 3, name: 'Akcje' });

    await user.click(screen.getByRole('button', { name: texts.addClassButton }));

    const nameInput = screen.getByLabelText(texts.classNameLabel);
    expect(nameInput).toHaveAttribute('aria-invalid', 'true');
    const describedBy = nameInput.getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();

    const errorEl = document.getElementById(describedBy!);
    expect(errorEl).toHaveTextContent(texts.validation.required);

    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(4);
  });

  it('edits an asset class inline and saves the new name', async () => {
    const user = userEvent.setup();
    await renderClassesView(user, nextDbName());
    await screen.findByRole('heading', { level: 3, name: 'Krypto' });

    await user.click(screen.getByRole('button', { name: 'Edytuj klasę Krypto' }));

    const kryptoSection = screen.getByRole('region', { name: 'Krypto' });
    const editInput = within(kryptoSection).getByLabelText(texts.classNameLabel);
    await user.clear(editInput);
    await user.type(editInput, 'Kryptowaluty');
    await user.click(within(kryptoSection).getByRole('button', { name: texts.saveButton }));

    expect(
      await screen.findByRole('heading', { level: 3, name: 'Kryptowaluty' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 3, name: 'Krypto' })).not.toBeInTheDocument();
  });

  it('cancels inline class edit on Escape and returns focus to the edit button', async () => {
    const user = userEvent.setup();
    await renderClassesView(user, nextDbName());
    await screen.findByRole('heading', { level: 3, name: 'Krypto' });

    await user.click(screen.getByRole('button', { name: 'Edytuj klasę Krypto' }));

    const kryptoSection = screen.getByRole('region', { name: 'Krypto' });
    const editInput = within(kryptoSection).getByLabelText(texts.classNameLabel);
    await user.clear(editInput);
    await user.type(editInput, 'Zmieniona');
    await user.keyboard('{Escape}');

    expect(screen.getByRole('heading', { level: 3, name: 'Krypto' })).toBeInTheDocument();
    expect(within(kryptoSection).queryByRole('button', { name: texts.saveButton })).toBeNull();
    expect(screen.getByRole('button', { name: 'Edytuj klasę Krypto' })).toHaveFocus();
  });

  it('adds, edits, archives, and restores a holding inside Gotówka', async () => {
    const user = userEvent.setup();
    await renderClassesView(user, nextDbName());
    await screen.findByRole('heading', { level: 3, name: 'Gotówka' });

    const cashSection = screen.getByRole('region', { name: 'Gotówka' });
    const holdingNameInput = within(cashSection).getByLabelText(texts.holdingNameLabel);
    const holdingNoteInput = within(cashSection).getByLabelText(texts.holdingNoteLabel);

    await user.type(holdingNameInput, 'Konto oszczędnościowe');
    await user.type(holdingNoteInput, 'Bank A');
    await user.click(within(cashSection).getByRole('button', { name: texts.addHoldingButton }));

    expect(await within(cashSection).findByText('Konto oszczędnościowe')).toBeInTheDocument();
    expect(within(cashSection).getByText('Bank A')).toBeInTheDocument();
    expect(holdingNameInput).toHaveValue('');
    expect(holdingNameInput).toHaveFocus();

    // Edit holding inline
    await user.click(
      within(cashSection).getByRole('button', { name: 'Edytuj pozycję Konto oszczędnościowe' }),
    );
    const editHoldingInput = within(cashSection).getAllByLabelText(texts.holdingNameLabel)[0]!;
    await user.clear(editHoldingInput);
    await user.type(editHoldingInput, 'Lokata 3M');
    await user.click(within(cashSection).getByRole('button', { name: texts.saveButton }));
    expect(await within(cashSection).findByText('Lokata 3M')).toBeInTheDocument();

    // Archive and restore holding
    await user.click(
      within(cashSection).getByRole('button', { name: 'Archiwizuj pozycję Lokata 3M' }),
    );
    await waitFor(() => {
      expect(within(cashSection).queryByText('Lokata 3M')).not.toBeInTheDocument();
    });

    await user.click(screen.getByLabelText(texts.showArchivedLabel));
    const restoreHoldingBtn = await screen.findByRole('button', {
      name: 'Przywróć pozycję Lokata 3M',
    });
    await user.click(restoreHoldingBtn);
    expect(await within(cashSection).findByText('Lokata 3M')).toBeInTheDocument();
  });

  it('adds a holding together with its first value (T39)', async () => {
    const user = userEvent.setup();
    await renderClassesView(user, nextDbName());
    await screen.findByRole('heading', { level: 3, name: 'Gotówka' });
    const cash = within(screen.getByRole('region', { name: 'Gotówka' }));
    const nameInput = cash.getByLabelText(texts.holdingNameLabel);
    const valueInput = cash.getByLabelText(texts.holdingValueLabel);

    await user.type(nameInput, 'Lokata');
    await user.type(valueInput, '12 500,50');
    await user.click(cash.getByRole('button', { name: texts.addHoldingButton }));

    expect(await cash.findByText('Lokata')).toBeInTheDocument();
    expect(await cash.findByText(/12\s500,50\szł/)).toBeInTheDocument();
    expect(cash.queryByText(texts.noValuation)).not.toBeInTheDocument();
    expect(valueInput).toHaveValue('');
    expect(nameInput).toHaveFocus();

    // Edycja pozycji nie ma pola wartości: kolejne kwoty dodaje się w „Wyceny”.
    await user.click(cash.getByRole('button', { name: itemLabel('edit', 'holding', 'Lokata') }));
    expect(cash.getAllByLabelText(texts.holdingNameLabel)).toHaveLength(2);
    expect(cash.getAllByLabelText(texts.holdingValueLabel)).toHaveLength(1);
  });

  it('shows both errors and saves nothing when the name is empty and the value invalid (T39)', async () => {
    const user = userEvent.setup();
    await renderClassesView(user, nextDbName());
    await screen.findByRole('heading', { level: 3, name: 'Gotówka' });
    const cash = within(screen.getByRole('region', { name: 'Gotówka' }));
    const nameInput = cash.getByLabelText(texts.holdingNameLabel);
    const valueInput = cash.getByLabelText(texts.holdingValueLabel);

    await user.type(valueInput, 'abc');
    await user.click(cash.getByRole('button', { name: texts.addHoldingButton }));

    expect(nameInput).toHaveAccessibleDescription(texts.validation.required);
    expect(valueInput).toHaveAccessibleDescription(texts.validation.invalidAmount);
    expect(nameInput).toHaveFocus();

    await user.type(nameInput, 'Lokata');
    await user.click(cash.getByRole('button', { name: texts.addHoldingButton }));

    expect(valueInput).toHaveFocus();
    expect(nameInput).toHaveValue('Lokata');
    expect(cash.getByText(texts.emptyHoldings)).toBeInTheDocument();
  });

  it('archives an asset class, reveals it in archived section, and restores it', async () => {
    const user = userEvent.setup();
    await renderClassesView(user, nextDbName());
    await screen.findByRole('heading', { level: 3, name: 'Akcje' });

    await user.click(screen.getByRole('button', { name: 'Archiwizuj klasę Akcje' }));

    await waitFor(() => {
      expect(screen.queryByRole('heading', { level: 3, name: 'Akcje' })).not.toBeInTheDocument();
    });

    await user.click(screen.getByLabelText(texts.showArchivedLabel));

    const restoreBtn = await screen.findByRole('button', { name: 'Przywróć klasę Akcje' });
    expect(restoreBtn).toBeInTheDocument();

    await user.click(restoreBtn);

    expect(await screen.findByRole('heading', { level: 3, name: 'Akcje' })).toBeInTheDocument();
  });

  it('persists created classes and holdings across unmount and remount with the same dbName', async () => {
    const user = userEvent.setup();
    const dbName = nextDbName();

    const firstRender = await renderClassesView(user, dbName);
    await screen.findByRole('heading', { level: 3, name: 'Gotówka' });

    await user.type(screen.getByLabelText(texts.classNameLabel), 'Surowce');
    await user.click(screen.getByRole('button', { name: texts.addClassButton }));
    expect(await screen.findByRole('heading', { level: 3, name: 'Surowce' })).toBeInTheDocument();

    const cashSection = screen.getByRole('region', { name: 'Gotówka' });
    await user.type(
      within(cashSection).getByLabelText(texts.holdingNameLabel),
      'Konto oszczędnościowe',
    );
    await user.click(within(cashSection).getByRole('button', { name: texts.addHoldingButton }));
    expect(await within(cashSection).findByText('Konto oszczędnościowe')).toBeInTheDocument();

    firstRender.unmount();

    await renderClassesView(user, dbName);
    expect(await screen.findByRole('heading', { level: 3, name: 'Surowce' })).toBeInTheDocument();
    const remountedCash = screen.getByRole('region', { name: 'Gotówka' });
    expect(await within(remountedCash).findByText('Konto oszczędnościowe')).toBeInTheDocument();
  });

  it('shows role="alert" with commandError and keeps class active when archive throws (A1)', async () => {
    const user = userEvent.setup();
    serviceOverrides.current.setAssetClassArchived = vi
      .fn()
      .mockRejectedValue(new Error('write failed'));

    await renderClassesView(user, nextDbName());
    await screen.findByRole('heading', { level: 3, name: 'Akcje' });

    await user.click(screen.getByRole('button', { name: 'Archiwizuj klasę Akcje' }));

    const akcjeSection = screen.getByRole('region', { name: 'Akcje' });
    expect(await within(akcjeSection).findByRole('alert')).toHaveTextContent(texts.commandError);
    expect(screen.getByRole('heading', { level: 3, name: 'Akcje' })).toBeInTheDocument();
  });

  it('shows role="alert" and keeps holding edit form open with typed name when save throws (A1)', async () => {
    const user = userEvent.setup();
    await renderClassesView(user, nextDbName());
    await screen.findByRole('heading', { level: 3, name: 'Gotówka' });

    const cashSection = screen.getByRole('region', { name: 'Gotówka' });
    await user.type(within(cashSection).getByLabelText(texts.holdingNameLabel), 'Lokata');
    await user.click(within(cashSection).getByRole('button', { name: texts.addHoldingButton }));
    expect(await within(cashSection).findByText('Lokata')).toBeInTheDocument();

    serviceOverrides.current.updateHolding = vi.fn().mockRejectedValue(new Error('write failed'));

    await user.click(within(cashSection).getByRole('button', { name: 'Edytuj pozycję Lokata' }));
    const editHoldingInput = within(cashSection).getAllByLabelText(texts.holdingNameLabel)[0]!;
    await user.clear(editHoldingInput);
    await user.type(editHoldingInput, 'Lokata VIP');
    await user.click(within(cashSection).getByRole('button', { name: texts.saveButton }));

    expect(await within(cashSection).findByRole('alert')).toHaveTextContent(texts.commandError);
    expect(editHoldingInput).toBeInTheDocument();
    expect(editHoldingInput).toHaveValue('Lokata VIP');
  });

  it('calls listValuations once without holdingId when rendering ClassesScreen with 3 holdings (B1)', async () => {
    const user = userEvent.setup();
    const dbName = nextDbName();

    const firstRender = await renderClassesView(user, dbName);
    await screen.findByRole('heading', { level: 3, name: 'Gotówka' });

    const cashSection = screen.getByRole('region', { name: 'Gotówka' });
    for (const name of ['Pozycja 1', 'Pozycja 2', 'Pozycja 3']) {
      await user.type(within(cashSection).getByLabelText(texts.holdingNameLabel), name);
      await user.click(within(cashSection).getByRole('button', { name: texts.addHoldingButton }));
      expect(await within(cashSection).findByText(name)).toBeInTheDocument();
    }

    firstRender.unmount();
    listValuationsSpy.mockClear();

    await renderClassesView(user, dbName);
    await screen.findByRole('heading', { level: 3, name: 'Gotówka' });
    const remountedCash = screen.getByRole('region', { name: 'Gotówka' });
    expect(await within(remountedCash).findByText('Pozycja 3')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: texts.navBackup }));
    await screen.findByRole('heading', { level: 2, name: texts.backupTitle });
    listValuationsSpy.mockClear();

    await user.click(screen.getByRole('button', { name: texts.navClasses }));
    await screen.findByRole('heading', { level: 3, name: 'Gotówka' });
    const reopenedCash = screen.getByRole('region', { name: 'Gotówka' });
    expect(await within(reopenedCash).findByText('Pozycja 3')).toBeInTheDocument();

    expect(listValuationsSpy).toHaveBeenCalledTimes(1);
    expect(listValuationsSpy.mock.calls[0]?.[0]).toBeUndefined();
  });

  it('shows budget contributions next to linked holdings and classes', async () => {
    const user = userEvent.setup();
    await renderClassesView(user, nextDbName());
    const stocks = await screen.findByRole('region', { name: 'Akcje' });
    await user.type(within(stocks).getByLabelText(texts.holdingNameLabel), 'Pozycja A');
    await user.click(within(stocks).getByRole('button', { name: texts.addHoldingButton }));
    await within(stocks).findByText('Pozycja A');

    await user.click(screen.getByRole('button', { name: texts.navBudget }));
    await user.click(await screen.findByRole('button', { name: budgetTexts.tabCategories }));
    const savings = await screen.findByRole('region', { name: budgetTexts.kindTitles.savings });
    const link = async (category: string, target: string) => {
      await user.type(within(savings).getByLabelText(budgetTexts.newCategoryLabel), category);
      await user.click(within(savings).getByRole('button', { name: budgetTexts.addButton }));
      await within(savings).findByText(category);
      await user.click(
        within(savings).getByRole('button', {
          name: `${budgetTexts.linkActionLabel}: ${category}`,
        }),
      );
      await user.selectOptions(within(savings).getByLabelText(budgetTexts.linkLabel), target);
      await user.click(within(savings).getByRole('button', { name: texts.saveButton }));
      await within(savings).findByText(`${budgetTexts.linkPrefix} ${target}`);
    };
    await link('Oszczędność C', 'Pozycja A (Akcje)');
    await link('Oszczędność D', 'Obligacje');

    await user.click(screen.getByRole('button', { name: budgetTexts.tabTransactions }));
    const addSaving = async (category: string, amount: string) => {
      await user.click(await screen.findByRole('button', { name: budgetTexts.txAdd }));
      const form = screen.getByRole('group', { name: budgetTexts.txFormAddLegend });
      await user.click(within(form).getByLabelText(budgetTexts.kindSingular.savings));
      await user.selectOptions(within(form).getByLabelText(budgetTexts.txCategoryLabel), category);
      await user.type(within(form).getByLabelText(budgetTexts.txAmountLabel), amount);
      await user.click(within(form).getByRole('button', { name: texts.saveButton }));
      await screen.findByRole('button', { name: budgetTexts.txAdd });
    };
    await addSaving('Oszczędność C', '500');
    await addSaving('Oszczędność D', '300');

    await user.click(screen.getByRole('button', { name: texts.navClasses }));
    const stocksAgain = await screen.findByRole('region', { name: 'Akcje' });
    const norm = (el: HTMLElement) => (el.textContent ?? '').replace(/\s/g, ' ');
    const texts500 = await within(stocksAgain).findAllByText(/Wpłaty z budżetu:/);
    expect(texts500.map(norm)).toEqual([
      'Wpłaty z budżetu: 500,00 zł',
      'Wpłaty z budżetu: 500,00 zł',
    ]);
    const bonds = screen.getByRole('region', { name: 'Obligacje' });
    expect(norm(within(bonds).getByText(/Wpłaty z budżetu:/))).toBe('Wpłaty z budżetu: 300,00 zł');
    const cash = screen.getByRole('region', { name: 'Gotówka' });
    expect(within(cash).queryByText(/Wpłaty z budżetu:/)).toBeNull();
  });

  describe('deletion (T25)', () => {
    async function open(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
      await renderClassesView(user, nextDbName());
      await screen.findByRole('heading', { level: 3, name: 'Akcje' });
      return screen.getByRole('region', { name: 'Akcje' });
    }

    async function addHolding(
      user: ReturnType<typeof userEvent.setup>,
      section: HTMLElement,
      name: string,
    ): Promise<void> {
      await user.type(within(section).getByLabelText(texts.holdingNameLabel), name);
      await user.click(within(section).getByRole('button', { name: texts.addHoldingButton }));
      await within(section).findByText(name);
    }

    const trash = (kind: 'class' | 'holding', name: string) =>
      screen.getByRole('button', { name: itemLabel('delete', kind, name) });

    it('deletes a holding without history and focuses the class heading', async () => {
      const user = userEvent.setup();
      const section = await open(user);
      await addHolding(user, section, 'Pozycja A');
      await user.click(trash('holding', 'Pozycja A'));
      await screen.findByText(deleteQuestion('Pozycja A'));
      await user.click(screen.getByRole('button', { name: texts.confirmDeleteButton }));
      await waitFor(() => expect(within(section).queryByText('Pozycja A')).toBeNull());
      await waitFor(() =>
        expect(within(section).getByRole('heading', { name: 'Akcje' })).toHaveFocus(),
      );
    });

    it('offers archiving for a holding with a valuation', async () => {
      const user = userEvent.setup();
      const section = await open(user);
      await addHolding(user, section, 'Pozycja A');
      await user.click(
        within(section).getByRole('button', { name: holdingValuationsLabel('Pozycja A') }),
      );
      await user.type(await within(section).findByLabelText(texts.valuationAmountLabel), '100');
      await user.click(within(section).getByRole('button', { name: texts.saveValuationButton }));
      await within(section).findByRole('button', { name: /^Usuń wycenę/ });

      await user.click(trash('holding', 'Pozycja A'));
      await screen.findByText(holdingInUseText({ valuations: 1, linkedCategories: 0 }));
      await user.click(screen.getByRole('button', { name: texts.archiveButton }));
      await waitFor(() => expect(within(section).queryByText('Pozycja A')).toBeNull());

      await user.click(screen.getByLabelText(texts.showArchivedLabel));
      expect(await screen.findByText('Pozycja A')).toBeInTheDocument();
    });

    it('deletes an empty class and blocks one that has holdings', async () => {
      const user = userEvent.setup();
      const section = await open(user);
      await addHolding(user, section, 'Pozycja A');

      await user.click(trash('class', 'Akcje'));
      await screen.findByText(assetClassInUseText({ holdings: 1, linkedCategories: 0 }));
      expect(screen.queryByRole('button', { name: texts.confirmDeleteButton })).toBeNull();

      await user.click(trash('class', 'Krypto'));
      await screen.findByText(deleteQuestion('Krypto'));
      await user.click(screen.getByRole('button', { name: texts.confirmDeleteButton }));
      await waitFor(() => expect(screen.queryByRole('heading', { name: 'Krypto' })).toBeNull());
      await waitFor(() =>
        expect(screen.getByRole('group', { name: texts.classesSectionTitle })).toHaveFocus(),
      );
    });
  });
});
