import 'fake-indexeddb/auto';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { texts } from './texts';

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

  it('renders 4 default asset classes on start', async () => {
    const user = userEvent.setup();
    await renderClassesView(user, nextDbName());

    expect(await screen.findByRole('heading', { level: 2, name: 'Akcje' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Obligacje' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Krypto' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Gotówka' })).toBeInTheDocument();
  });

  it('adds a new asset class, clears input, and returns focus to name field', async () => {
    const user = userEvent.setup();
    await renderClassesView(user, nextDbName());
    await screen.findByRole('heading', { level: 2, name: 'Akcje' });

    const nameInput = screen.getByLabelText(texts.classNameLabel);
    await user.type(nameInput, 'ETF');
    await user.click(screen.getByRole('button', { name: texts.addClassButton }));

    expect(await screen.findByRole('heading', { level: 2, name: 'ETF' })).toBeInTheDocument();
    expect(nameInput).toHaveValue('');
    expect(nameInput).toHaveFocus();
  });

  it('shows validation error linked with aria-describedby when adding class with empty name', async () => {
    const user = userEvent.setup();
    await renderClassesView(user, nextDbName());
    await screen.findByRole('heading', { level: 2, name: 'Akcje' });

    await user.click(screen.getByRole('button', { name: texts.addClassButton }));

    const nameInput = screen.getByLabelText(texts.classNameLabel);
    expect(nameInput).toHaveAttribute('aria-invalid', 'true');
    const describedBy = nameInput.getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();

    const errorEl = document.getElementById(describedBy!);
    expect(errorEl).toHaveTextContent(texts.validation.required);

    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(5);
  });

  it('edits an asset class inline and saves the new name', async () => {
    const user = userEvent.setup();
    await renderClassesView(user, nextDbName());
    await screen.findByRole('heading', { level: 2, name: 'Krypto' });

    await user.click(screen.getByRole('button', { name: 'Edytuj klasę Krypto' }));

    const kryptoSection = screen.getByRole('region', { name: 'Krypto' });
    const editInput = within(kryptoSection).getByLabelText(texts.classNameLabel);
    await user.clear(editInput);
    await user.type(editInput, 'Kryptowaluty');
    await user.click(within(kryptoSection).getByRole('button', { name: texts.saveButton }));

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Kryptowaluty' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2, name: 'Krypto' })).not.toBeInTheDocument();
  });

  it('cancels inline class edit on Escape and returns focus to the edit button', async () => {
    const user = userEvent.setup();
    await renderClassesView(user, nextDbName());
    await screen.findByRole('heading', { level: 2, name: 'Krypto' });

    await user.click(screen.getByRole('button', { name: 'Edytuj klasę Krypto' }));

    const kryptoSection = screen.getByRole('region', { name: 'Krypto' });
    const editInput = within(kryptoSection).getByLabelText(texts.classNameLabel);
    await user.clear(editInput);
    await user.type(editInput, 'Zmieniona');
    await user.keyboard('{Escape}');

    expect(screen.getByRole('heading', { level: 2, name: 'Krypto' })).toBeInTheDocument();
    expect(within(kryptoSection).queryByRole('button', { name: texts.saveButton })).toBeNull();
    expect(screen.getByRole('button', { name: 'Edytuj klasę Krypto' })).toHaveFocus();
  });

  it('adds, edits, archives, and restores a holding inside Gotówka', async () => {
    const user = userEvent.setup();
    await renderClassesView(user, nextDbName());
    await screen.findByRole('heading', { level: 2, name: 'Gotówka' });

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

  it('archives an asset class, reveals it in archived section, and restores it', async () => {
    const user = userEvent.setup();
    await renderClassesView(user, nextDbName());
    await screen.findByRole('heading', { level: 2, name: 'Akcje' });

    await user.click(screen.getByRole('button', { name: 'Archiwizuj klasę Akcje' }));

    await waitFor(() => {
      expect(screen.queryByRole('heading', { level: 2, name: 'Akcje' })).not.toBeInTheDocument();
    });

    await user.click(screen.getByLabelText(texts.showArchivedLabel));

    const restoreBtn = await screen.findByRole('button', { name: 'Przywróć klasę Akcje' });
    expect(restoreBtn).toBeInTheDocument();

    await user.click(restoreBtn);

    expect(await screen.findByRole('heading', { level: 2, name: 'Akcje' })).toBeInTheDocument();
  });

  it('persists created classes and holdings across unmount and remount with the same dbName', async () => {
    const user = userEvent.setup();
    const dbName = nextDbName();

    const firstRender = await renderClassesView(user, dbName);
    await screen.findByRole('heading', { level: 2, name: 'Gotówka' });

    await user.type(screen.getByLabelText(texts.classNameLabel), 'Surowce');
    await user.click(screen.getByRole('button', { name: texts.addClassButton }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Surowce' })).toBeInTheDocument();

    const cashSection = screen.getByRole('region', { name: 'Gotówka' });
    await user.type(
      within(cashSection).getByLabelText(texts.holdingNameLabel),
      'Konto oszczędnościowe',
    );
    await user.click(within(cashSection).getByRole('button', { name: texts.addHoldingButton }));
    expect(await within(cashSection).findByText('Konto oszczędnościowe')).toBeInTheDocument();

    firstRender.unmount();

    await renderClassesView(user, dbName);
    expect(await screen.findByRole('heading', { level: 2, name: 'Surowce' })).toBeInTheDocument();
    const remountedCash = screen.getByRole('region', { name: 'Gotówka' });
    expect(await within(remountedCash).findByText('Konto oszczędnościowe')).toBeInTheDocument();
  });
});
