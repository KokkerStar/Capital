import 'fake-indexeddb/auto';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CapitalService } from '../app';
import { App } from './App';
import { budgetTexts, texts } from './texts';

const serviceOverrides = vi.hoisted(() => ({
  current: {} as Partial<CapitalService>,
}));

vi.mock('../app/capitalService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../app/capitalService')>();
  return {
    ...actual,
    createCapitalService: (...args: Parameters<typeof actual.createCapitalService>) => {
      const base = actual.createCapitalService(...args);
      return {
        ...base,
        listValuations: (...callArgs: Parameters<CapitalService['listValuations']>) =>
          serviceOverrides.current.listValuations
            ? serviceOverrides.current.listValuations(...callArgs)
            : base.listValuations(...callArgs),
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

async function addHoldingInClass(
  user: ReturnType<typeof userEvent.setup>,
  className: string,
  holdingName: string,
): Promise<void> {
  await screen.findByRole('heading', { level: 3, name: className });
  const classSection = screen.getByRole('region', { name: className });
  const scoped = within(classSection);
  await user.type(scoped.getByLabelText(texts.holdingNameLabel), holdingName);
  await user.click(scoped.getByRole('button', { name: texts.addHoldingButton }));
  await scoped.findByText(holdingName);
}

async function addValuationToHolding(
  user: ReturnType<typeof userEvent.setup>,
  holdingName: string,
  amount: string,
  date: string,
): Promise<void> {
  const valuationsBtn = screen.getByRole('button', { name: `Wyceny pozycji ${holdingName}` });
  await user.click(valuationsBtn);
  const holdingItem = valuationsBtn.closest('li');
  if (!holdingItem) {
    throw new Error(`Holding item not found for ${holdingName}`);
  }
  const scoped = within(holdingItem);
  const amountInput = await scoped.findByLabelText(texts.valuationAmountLabel);
  await user.clear(amountInput);
  await user.type(amountInput, amount);

  const dateInput = scoped.getByLabelText(texts.valuationDateLabel);
  await user.clear(dateInput);
  await user.type(dateInput, date);

  await user.click(scoped.getByRole('button', { name: texts.saveValuationButton }));
  await scoped.findByText(date.split('-').reverse().join('.'));
  // Collapse panel so subsequent holding forms have unique labels if needed
  await user.click(valuationsBtn);
}

describe('BudgetCapitalCard (via App)', () => {
  const createdDbs: string[] = [];

  afterEach(async () => {
    serviceOverrides.current = {};
    cleanup();
    while (createdDbs.length > 0) {
      await deleteDb(createdDbs.pop()!);
    }
  });

  function renderApp(): ReturnType<typeof userEvent.setup> {
    const dbName = `capital-card-test-${crypto.randomUUID()}`;
    createdDbs.push(dbName);
    render(<App dbName={dbName} />);
    return userEvent.setup();
  }

  async function openCard(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
    await user.click(await screen.findByRole('button', { name: texts.navBudget }));
    return screen.findByRole('region', { name: budgetTexts.dashCapitalTitle });
  }

  function legend(card: HTMLElement): string[] {
    const list = within(card).getByRole('list', { name: texts.allocationByClassesCaption });
    return within(list)
      .getAllByRole('listitem')
      .map((item) =>
        Array.from(item.children)
          .map((cell) => (cell.textContent ?? '').replace(/\s/g, ' '))
          .filter(Boolean)
          .join(' | '),
      );
  }

  it('invites to add valuations when there are none and opens Klasy i pozycje', async () => {
    const user = renderApp();
    const card = await openCard(user);

    expect(await within(card).findByText(texts.emptyDashboardHint)).toBeInTheDocument();
    expect(within(card).getByText(texts.noValuationsYet)).toBeInTheDocument();
    expect(screen.queryByTestId('allocation-chart')).toBeNull();

    await user.click(within(card).getByRole('button', { name: texts.goToClassesButton }));
    expect(
      await screen.findByRole('heading', { level: 2, name: texts.classesSectionTitle }),
    ).toBeInTheDocument();
  });

  it('shows the same allocation as the capital dashboard, whatever the budget period', async () => {
    const user = renderApp();
    await user.click(await screen.findByRole('button', { name: texts.goToClassesButton }));
    await addHoldingInClass(user, 'Akcje', 'ETF Global');
    await addValuationToHolding(user, 'ETF Global', '750,00', '2026-12-10');
    await addHoldingInClass(user, 'Obligacje', 'EDO');
    await addValuationToHolding(user, 'EDO', '250,00', '2026-12-15');
    await addHoldingInClass(user, 'Gotówka', 'Karta kredytowa');
    await addValuationToHolding(user, 'Karta kredytowa', '-100,00', '2026-12-16');
    await addHoldingInClass(user, 'Krypto', 'Portfel sprzętowy');

    await user.click(screen.getByRole('button', { name: texts.navDashboard }));
    const table = await screen.findByRole('table', { name: texts.allocationByClassesCaption });
    expect(within(table).getByText('75,00%')).toBeInTheDocument();
    expect(within(table).getByText('25,00%')).toBeInTheDocument();

    // Kategoria, żeby pulpit budżetu miał wybór okresu
    await user.click(screen.getByRole('button', { name: texts.navBudget }));
    const tabs = screen.getByRole('group', { name: budgetTexts.tabsLabel });
    await user.click(within(tabs).getByRole('button', { name: budgetTexts.tabCategories }));
    const income = await screen.findByRole('region', { name: budgetTexts.kindTitles.income });
    await user.type(within(income).getByLabelText(budgetTexts.newCategoryLabel), 'Wpływ A');
    await user.click(within(income).getByRole('button', { name: budgetTexts.addButton }));
    await within(income).findByText('Wpływ A');
    await user.click(within(tabs).getByRole('button', { name: budgetTexts.tabDashboard }));

    const card = await screen.findByRole('region', { name: budgetTexts.dashCapitalTitle });
    expect(await within(card).findByTestId('allocation-chart')).toBeInTheDocument();
    expect(screen.getAllByTestId('allocation-chart')).toHaveLength(1);
    expect(within(card).getByText('900,00 zł')).toBeInTheDocument();
    expect(within(card).getByText('Ostatnia wycena: 16.12.2026')).toBeInTheDocument();
    expect(legend(card)).toEqual([
      'Akcje | 750,00 zł | 75,00%',
      'Obligacje | 250,00 zł | 25,00%',
      `Krypto | 0,00 zł | ${texts.shareDash}`,
      `Gotówka | -100,00 zł | ${texts.shareDash}`,
    ]);
    expect(within(card).getByText(texts.negativeValuesNote)).toBeInTheDocument();
    expect(within(card).getByText('Bez wyceny: Portfel sprzętowy')).toBeInTheDocument();

    const before = card.textContent;
    await user.selectOptions(screen.getByLabelText(budgetTexts.dashPeriodLabel), 'styczeń');
    await user.click(screen.getByRole('button', { name: budgetTexts.previousYear }));
    await screen.findAllByText(budgetTexts.dashEmptySection);
    // Ten sam element: zmiana okresu nie montuje karty od nowa, więc nic nie miga.
    expect(screen.getByRole('region', { name: budgetTexts.dashCapitalTitle })).toBe(card);
    expect(card.textContent).toBe(before);
  });

  it('keeps the budget dashboard usable when valuations cannot be read', async () => {
    serviceOverrides.current.listValuations = vi.fn().mockRejectedValue(new Error('read failed'));
    const user = renderApp();
    const card = await openCard(user);

    expect(await within(card).findByRole('alert')).toHaveTextContent(texts.unknownError);
    expect(screen.getByText(budgetTexts.dashNoCategories)).toBeInTheDocument();
  });
});
