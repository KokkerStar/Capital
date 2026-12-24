import 'fake-indexeddb/auto';
import type { JSX } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatIsoDate, type IsoDate } from '../domain';
import { CapitalProvider, useAppStatus, useCapitalService, type CapitalService } from '../app';
import { App } from './App';
import { ClassesScreen } from './ClassesScreen';
import { texts } from './texts';

const normalizeSpaces = (value: string): string => value.replace(/[\u00A0\u202F]/g, ' ');

function localToday(): IsoDate {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function deleteDb(name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve();
  });
}

async function addHoldingInCash(
  user: ReturnType<typeof userEvent.setup>,
  name = 'Konto oszczędnościowe',
): Promise<HTMLElement> {
  await screen.findByRole('heading', { level: 3, name: 'Gotówka' });
  const cashSection = screen.getByRole('region', { name: 'Gotówka' });
  const nameInput = within(cashSection).getByLabelText(texts.holdingNameLabel);
  await user.type(nameInput, name);
  await user.click(within(cashSection).getByRole('button', { name: texts.addHoldingButton }));
  await within(cashSection).findByText(name);
  return cashSection;
}

function getHoldingListItem(section: HTMLElement, name: string): HTMLElement {
  const labelEl = within(section).getByText(name);
  const item = labelEl.closest('li.holding-item');
  if (!item) {
    throw new Error(`Could not find holding item for ${name}`);
  }
  return item as HTMLElement;
}

describe('ValuationsPanel', () => {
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

  it('shows "Brak wyceny" in holding row and empty state when panel is expanded', async () => {
    const user = userEvent.setup();
    await renderClassesView(user, nextDbName());

    const cashSection = await addHoldingInCash(user);
    const holdingItem = getHoldingListItem(cashSection, 'Konto oszczędnościowe');

    expect(await within(holdingItem).findByText(texts.noValuation)).toBeInTheDocument();

    const toggleBtn = within(holdingItem).getByRole('button', {
      name: 'Wyceny pozycji Konto oszczędnościowe',
    });
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
    const panelId = toggleBtn.getAttribute('aria-controls');
    expect(panelId).toBeTruthy();

    await user.click(toggleBtn);

    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
    const panel = document.getElementById(panelId!);
    expect(panel).not.toBeNull();
    expect(within(panel!).getByText(texts.emptyValuations)).toBeInTheDocument();
  });

  it('adds a valuation with Polish amount and today date, updates row, resets form, and focuses amount', async () => {
    const user = userEvent.setup();
    const today = localToday();
    const formattedToday = formatIsoDate(today);
    await renderClassesView(user, nextDbName());

    const cashSection = await addHoldingInCash(user);
    const holdingItem = getHoldingListItem(cashSection, 'Konto oszczędnościowe');
    await user.click(
      within(holdingItem).getByRole('button', { name: 'Wyceny pozycji Konto oszczędnościowe' }),
    );

    const amountInput = within(holdingItem).getByLabelText(texts.valuationAmountLabel);
    const dateInput = within(holdingItem).getByLabelText(texts.valuationDateLabel);
    expect(dateInput).toHaveValue(today);

    await user.type(amountInput, '1 234,56');
    await user.click(within(holdingItem).getByRole('button', { name: texts.saveValuationButton }));

    await waitFor(() => {
      const row = holdingItem.querySelector('.holding-row')!;
      expect(normalizeSpaces(row.textContent ?? '')).toContain('1234,56 zł');
      expect(row.textContent).toContain(`z dnia ${formattedToday}`);
    });

    expect(amountInput).toHaveValue('');
    expect(dateInput).toHaveValue(today);
    expect(amountInput).toHaveFocus();
  });

  it('shows validation errors for too many decimals and invalid format without saving', async () => {
    const user = userEvent.setup();
    await renderClassesView(user, nextDbName());

    const cashSection = await addHoldingInCash(user);
    const holdingItem = getHoldingListItem(cashSection, 'Konto oszczędnościowe');
    await user.click(
      within(holdingItem).getByRole('button', { name: 'Wyceny pozycji Konto oszczędnościowe' }),
    );

    const amountInput = within(holdingItem).getByLabelText(texts.valuationAmountLabel);
    const saveBtn = within(holdingItem).getByRole('button', { name: texts.saveValuationButton });

    await user.type(amountInput, '12,345');
    await user.click(saveBtn);

    expect(amountInput).toHaveAttribute('aria-invalid', 'true');
    const describedBy1 = amountInput.getAttribute('aria-describedby');
    expect(describedBy1).toBeTruthy();
    expect(document.getElementById(describedBy1!)).toHaveTextContent(
      'Maksymalnie 2 miejsca po przecinku.',
    );
    expect(within(holdingItem).getByText(texts.emptyValuations)).toBeInTheDocument();

    await user.clear(amountInput);
    await user.type(amountInput, 'abc');
    await user.click(saveBtn);

    expect(amountInput).toHaveAttribute('aria-invalid', 'true');
    const describedBy2 = amountInput.getAttribute('aria-describedby');
    expect(document.getElementById(describedBy2!)).toHaveTextContent('Wpisz kwotę, np. 1 234,56.');
    expect(within(holdingItem).getByText(texts.emptyValuations)).toBeInTheDocument();
  });

  it('orders history newest first, edits inline returning focus to Edit, and deletes with confirmation or cancel', async () => {
    const user = userEvent.setup();
    await renderClassesView(user, nextDbName());

    const cashSection = await addHoldingInCash(user);
    const holdingItem = getHoldingListItem(cashSection, 'Konto oszczędnościowe');
    await user.click(
      within(holdingItem).getByRole('button', { name: 'Wyceny pozycji Konto oszczędnościowe' }),
    );

    const amountInput = within(holdingItem).getByLabelText(texts.valuationAmountLabel);
    const dateInput = within(holdingItem).getByLabelText(texts.valuationDateLabel);
    const saveBtn = within(holdingItem).getByRole('button', { name: texts.saveValuationButton });

    // Add 2026-12-01: 1000,00
    await user.type(amountInput, '1000,00');
    fireEvent.change(dateInput, { target: { value: '2026-12-01' } });
    await user.click(saveBtn);

    await waitFor(() => {
      const row = holdingItem.querySelector('.holding-row')!;
      expect(normalizeSpaces(row.textContent ?? '')).toContain('1000,00 zł');
    });

    // Add 2026-12-10: 1200,00
    await user.type(amountInput, '1200,00');
    fireEvent.change(dateInput, { target: { value: '2026-12-10' } });
    await user.click(saveBtn);

    await waitFor(() => {
      const row = holdingItem.querySelector('.holding-row')!;
      expect(normalizeSpaces(row.textContent ?? '')).toContain('1200,00 zł');
      expect(row.textContent).toContain('z dnia 10.12.2026');
    });

    const historyItems = holdingItem.querySelectorAll('li.valuation-item');
    expect(historyItems).toHaveLength(2);
    expect(historyItems[0]?.textContent).toContain('10.12.2026');
    expect(historyItems[1]?.textContent).toContain('01.12.2026');

    // Edit 10.12 entry to 900,00
    await user.click(
      within(holdingItem).getByRole('button', { name: 'Edytuj wycenę z 10.12.2026' }),
    );
    const editRow = holdingItem.querySelectorAll('li.valuation-item')[0] as HTMLElement;
    const editAmountInput = within(editRow).getByLabelText(texts.valuationAmountLabel);
    expect(editAmountInput).toHaveValue('1200,00');
    await user.clear(editAmountInput);
    await user.type(editAmountInput, '900,00');
    await user.click(within(editRow).getByRole('button', { name: texts.saveButton }));

    await waitFor(() => {
      const row = holdingItem.querySelector('.holding-row')!;
      expect(normalizeSpaces(row.textContent ?? '')).toContain('900,00 zł');
    });
    await waitFor(() =>
      expect(
        within(holdingItem).getByRole('button', { name: 'Edytuj wycenę z 10.12.2026' }),
      ).toHaveFocus(),
    );

    // Two-step delete cancel keeps entry
    await user.click(within(holdingItem).getByRole('button', { name: 'Usuń wycenę z 10.12.2026' }));
    await user.click(within(holdingItem).getByRole('button', { name: texts.cancelButton }));
    expect(holdingItem.querySelectorAll('li.valuation-item')).toHaveLength(2);

    // Two-step delete confirm removes 10.12 entry, row reverts to 01.12 (1000,00 zł)
    await user.click(within(holdingItem).getByRole('button', { name: 'Usuń wycenę z 10.12.2026' }));
    await user.click(within(holdingItem).getByRole('button', { name: texts.confirmDeleteButton }));

    await waitFor(() => {
      const row = holdingItem.querySelector('.holding-row')!;
      expect(normalizeSpaces(row.textContent ?? '')).toContain('1000,00 zł');
      expect(row.textContent).toContain('z dnia 01.12.2026');
    });
    expect(holdingItem.querySelectorAll('li.valuation-item')).toHaveLength(1);

    // Delete last valuation -> row becomes "Brak wyceny" and focus moves to amount input (Review Focus 4)
    await user.click(within(holdingItem).getByRole('button', { name: 'Usuń wycenę z 01.12.2026' }));
    await user.click(within(holdingItem).getByRole('button', { name: texts.confirmDeleteButton }));

    await waitFor(() => {
      expect(within(holdingItem).getByText(texts.noValuation)).toBeInTheDocument();
      expect(within(holdingItem).getByText(texts.emptyValuations)).toBeInTheDocument();
    });
    // Lista znika przy odświeżeniu danych, chwilę przed przeniesieniem fokusu.
    await waitFor(() =>
      expect(within(holdingItem).getByLabelText(texts.valuationAmountLabel)).toHaveFocus(),
    );
  });

  it('orders multiple valuations on the same day by newest createdAt first (Review Focus 2)', async () => {
    const user = userEvent.setup();
    const dbName = nextDbName();
    let tick = 0;

    function TestWrapper(): JSX.Element {
      const status = useAppStatus();
      return status.state === 'ready' ? <ClassesScreen /> : <p>loading</p>;
    }

    render(
      <CapitalProvider
        dbName={dbName}
        deps={{
          today: () => '2026-12-19',
          now: () => {
            tick += 1;
            return `2026-12-19T12:00:${String(tick).padStart(2, '0')}.000Z`;
          },
        }}
      >
        <TestWrapper />
      </CapitalProvider>,
    );

    const cashSection = await addHoldingInCash(user);
    const holdingItem = getHoldingListItem(cashSection, 'Konto oszczędnościowe');
    await user.click(
      within(holdingItem).getByRole('button', { name: 'Wyceny pozycji Konto oszczędnościowe' }),
    );

    const amountInput = within(holdingItem).getByLabelText(texts.valuationAmountLabel);
    const saveBtn = within(holdingItem).getByRole('button', { name: texts.saveValuationButton });

    await user.type(amountInput, '1000,00');
    await user.click(saveBtn);
    await waitFor(() => {
      expect(holdingItem.querySelectorAll('li.valuation-item')).toHaveLength(1);
    });

    await user.type(amountInput, '1500,00');
    await user.click(saveBtn);

    await waitFor(() => {
      expect(holdingItem.querySelectorAll('li.valuation-item')).toHaveLength(2);
    });

    const row = holdingItem.querySelector('.holding-row')!;
    expect(normalizeSpaces(row.textContent ?? '')).toContain('1500,00 zł');

    const historyItems = holdingItem.querySelectorAll('li.valuation-item');
    expect(normalizeSpaces(historyItems[0]?.textContent ?? '')).toContain('1500,00 zł');
    expect(normalizeSpaces(historyItems[1]?.textContent ?? '')).toContain('1000,00 zł');
  });

  it('marks negative valuation with value-negative class and formatted text', async () => {
    const user = userEvent.setup();
    await renderClassesView(user, nextDbName());

    const cashSection = await addHoldingInCash(user);
    const holdingItem = getHoldingListItem(cashSection, 'Konto oszczędnościowe');
    await user.click(
      within(holdingItem).getByRole('button', { name: 'Wyceny pozycji Konto oszczędnościowe' }),
    );

    const amountInput = within(holdingItem).getByLabelText(texts.valuationAmountLabel);
    await user.type(amountInput, '-200,00');
    await user.click(within(holdingItem).getByRole('button', { name: texts.saveValuationButton }));

    await waitFor(() => {
      const valueEl = holdingItem.querySelector('.holding-row .value-negative');
      expect(valueEl).not.toBeNull();
      expect(normalizeSpaces(valueEl!.textContent ?? '')).toBe('-200,00 zł');
    });
  });

  it('displays role="alert" without unhandled rejection when service throws on save (Review Focus 5)', async () => {
    const user = userEvent.setup();
    const dbName = nextDbName();
    let capturedService: CapitalService | undefined;

    function Bridge(): JSX.Element {
      const status = useAppStatus();
      if (status.state !== 'ready') {
        return <p>loading</p>;
      }
      return (
        <>
          <ServiceCapture
            onService={(s) => {
              capturedService = s;
            }}
          />
          <ClassesScreen />
        </>
      );
    }

    function ServiceCapture({ onService }: { onService: (s: CapitalService) => void }): null {
      onService(useCapitalService());
      return null;
    }

    const unhandledRejections: unknown[] = [];
    const onUnhandled = (event: PromiseRejectionEvent): void => {
      unhandledRejections.push(event.reason);
    };
    window.addEventListener('unhandledrejection', onUnhandled);

    try {
      render(
        <CapitalProvider dbName={dbName}>
          <Bridge />
        </CapitalProvider>,
      );

      const cashSection = await addHoldingInCash(user);
      const holdingItem = getHoldingListItem(cashSection, 'Konto oszczędnościowe');
      await user.click(
        within(holdingItem).getByRole('button', { name: 'Wyceny pozycji Konto oszczędnościowe' }),
      );

      expect(capturedService).toBeDefined();
      vi.spyOn(capturedService!, 'addValuation').mockRejectedValueOnce(
        new Error('DB write failed'),
      );

      const amountInput = within(holdingItem).getByLabelText(texts.valuationAmountLabel);
      await user.type(amountInput, '500,00');
      await user.click(
        within(holdingItem).getByRole('button', { name: texts.saveValuationButton }),
      );

      const alert = await within(holdingItem).findByRole('alert');
      expect(alert).toHaveTextContent(texts.commandError);
      expect(unhandledRejections).toHaveLength(0);
    } finally {
      window.removeEventListener('unhandledrejection', onUnhandled);
    }
  });

  it('persists valuations across unmount and remount with the same dbName', async () => {
    const user = userEvent.setup();
    const dbName = nextDbName();

    const firstRender = await renderClassesView(user, dbName);
    const cashSection = await addHoldingInCash(user);
    const holdingItem = getHoldingListItem(cashSection, 'Konto oszczędnościowe');
    await user.click(
      within(holdingItem).getByRole('button', { name: 'Wyceny pozycji Konto oszczędnościowe' }),
    );

    const amountInput = within(holdingItem).getByLabelText(texts.valuationAmountLabel);
    const dateInput = within(holdingItem).getByLabelText(texts.valuationDateLabel);
    await user.type(amountInput, '2500,50');
    fireEvent.change(dateInput, { target: { value: '2026-12-10' } });
    await user.click(within(holdingItem).getByRole('button', { name: texts.saveValuationButton }));

    await waitFor(() => {
      const row = holdingItem.querySelector('.holding-row')!;
      expect(normalizeSpaces(row.textContent ?? '')).toContain('2500,50 zł');
    });

    firstRender.unmount();

    await renderClassesView(user, dbName);
    await screen.findByRole('heading', { level: 3, name: 'Gotówka' });
    const remountedCash = screen.getByRole('region', { name: 'Gotówka' });
    await within(remountedCash).findByText('Konto oszczędnościowe');
    const remountedHolding = getHoldingListItem(remountedCash, 'Konto oszczędnościowe');

    await waitFor(() => {
      const row = remountedHolding.querySelector('.holding-row')!;
      expect(normalizeSpaces(row.textContent ?? '')).toContain('2500,50 zł');
      expect(row.textContent).toContain('z dnia 10.12.2026');
    });

    await user.click(
      within(remountedHolding).getByRole('button', {
        name: 'Wyceny pozycji Konto oszczędnościowe',
      }),
    );
    await waitFor(() => {
      const items = remountedHolding.querySelectorAll('li.valuation-item');
      expect(items).toHaveLength(1);
      expect(normalizeSpaces(items[0]?.textContent ?? '')).toContain('2500,50 zł');
      expect(items[0]?.textContent).toContain('10.12.2026');
    });
  });

  it('shows empty amount and future date validation errors and cancels edit on Escape', async () => {
    const user = userEvent.setup();
    await renderClassesView(user, nextDbName());

    const cashSection = await addHoldingInCash(user);
    const holdingItem = getHoldingListItem(cashSection, 'Konto oszczędnościowe');
    await user.click(
      within(holdingItem).getByRole('button', { name: 'Wyceny pozycji Konto oszczędnościowe' }),
    );

    const amountInput = within(holdingItem).getByLabelText(texts.valuationAmountLabel);
    const dateInput = within(holdingItem).getByLabelText(texts.valuationDateLabel);
    const saveBtn = within(holdingItem).getByRole('button', { name: texts.saveValuationButton });

    // Empty amount
    await user.click(saveBtn);
    expect(amountInput).toHaveAttribute('aria-invalid', 'true');
    expect(
      document.getElementById(amountInput.getAttribute('aria-describedby')!),
    ).toHaveTextContent('To pole jest wymagane.');

    // Future date
    await user.type(amountInput, '100,00');
    fireEvent.change(dateInput, { target: { value: '2099-01-01' } });
    await user.click(saveBtn);
    await waitFor(() => {
      expect(dateInput).toHaveAttribute('aria-invalid', 'true');
    });
    expect(document.getElementById(dateInput.getAttribute('aria-describedby')!)).toHaveTextContent(
      'Data nie może być z przyszłości.',
    );

    // Save valid valuation, open edit, press Escape -> focus returns to Edit
    fireEvent.change(dateInput, { target: { value: '2026-12-10' } });
    await user.click(saveBtn);
    const editBtn = await within(holdingItem).findByRole('button', {
      name: 'Edytuj wycenę z 10.12.2026',
    });
    await user.click(editBtn);

    const editRow = holdingItem.querySelector('li.valuation-item') as HTMLElement;
    const editAmountInput = within(editRow).getByLabelText(texts.valuationAmountLabel);
    await user.clear(editAmountInput);
    await user.type(editAmountInput, '999,00');
    await user.keyboard('{Escape}');

    expect(
      within(holdingItem).getByRole('button', { name: 'Edytuj wycenę z 10.12.2026' }),
    ).toHaveFocus();
    const row = holdingItem.querySelector('.holding-row')!;
    expect(normalizeSpaces(row.textContent ?? '')).toContain('100,00 zł');
  });
});
