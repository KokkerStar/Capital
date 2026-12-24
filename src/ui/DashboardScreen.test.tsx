import 'fake-indexeddb/auto';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CapitalService } from '../app';
import { App } from './App';
import { texts } from './texts';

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

describe('DashboardScreen (via App)', () => {
  const createdDbs: string[] = [];

  function nextDbName(): string {
    const name = `capital-dashboard-test-${crypto.randomUUID()}`;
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

  it('starts on Pulpit with aria-current="page", empty state, and switches to Klasy aktywów on button click', async () => {
    const user = userEvent.setup();
    render(<App dbName={nextDbName()} />);

    const nav = screen.getByRole('navigation', { name: texts.navLabel });
    const dashboardBtn = within(nav).getByRole('button', { name: texts.navDashboard });
    expect(dashboardBtn).toHaveAttribute('aria-current', 'page');

    expect(
      await screen.findByRole('heading', { level: 2, name: texts.dashboardTitle }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('net-capital')).toHaveTextContent('0,00 zł');
    expect(screen.getByText(texts.noValuationsYet)).toBeInTheDocument();
    expect(screen.getByText(texts.emptyDashboardHint)).toBeInTheDocument();
    expect(screen.queryByText(texts.capitalHistoryTitle)).not.toBeInTheDocument();

    const goBtn = screen.getByRole('button', { name: texts.goToClassesButton });
    await user.click(goBtn);

    expect(
      await screen.findByRole('heading', { level: 2, name: texts.classesSectionTitle }),
    ).toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: texts.navClasses })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('displays net capital, lazy chart, shares by classes/holdings, negative and unvalued holdings outside chart, and persists across remount', async () => {
    const user = userEvent.setup();
    const dbName = nextDbName();

    const { unmount } = render(<App dbName={dbName} />);

    // Go to classes and add two positive holdings in different classes
    await user.click(await screen.findByRole('button', { name: texts.goToClassesButton }));
    await addHoldingInClass(user, 'Akcje', 'ETF Global');
    await addValuationToHolding(user, 'ETF Global', '750,00', '2026-12-10');

    await addHoldingInClass(user, 'Obligacje', 'EDO');
    await addValuationToHolding(user, 'EDO', '250,00', '2026-12-15');

    // Return to dashboard
    await user.click(screen.getByRole('button', { name: texts.navDashboard }));

    expect(await screen.findByTestId('net-capital')).toHaveTextContent('1000,00 zł');
    expect(screen.getByText('Ostatnia wycena: 15.12.2026')).toBeInTheDocument();
    expect(await screen.findByTestId('allocation-chart')).toBeInTheDocument();

    const classesTable = screen.getByRole('table', { name: texts.allocationByClassesCaption });
    expect(within(classesTable).getByText('75,00%')).toBeInTheDocument();
    expect(within(classesTable).getByText('25,00%')).toBeInTheDocument();

    // Switch to Pozycji
    const radioGroup = screen.getByRole('radiogroup', { name: texts.showByLabel });
    await user.click(within(radioGroup).getByRole('radio', { name: texts.showByHoldings }));

    const holdingsTable = screen.getByRole('table', { name: texts.allocationByHoldingsCaption });
    expect(within(holdingsTable).getByText('ETF Global')).toBeInTheDocument();
    expect(within(holdingsTable).getByText('EDO')).toBeInTheDocument();

    // Add a negative holding (-200,00) and an unvalued holding
    await user.click(screen.getByRole('button', { name: texts.navClasses }));
    await addHoldingInClass(user, 'Gotówka', 'Karta kredytowa');
    await addValuationToHolding(user, 'Karta kredytowa', '-200,00', '2026-12-16');
    await addHoldingInClass(user, 'Krypto', 'Portfel sprzętowy');

    // Return to dashboard
    await user.click(screen.getByRole('button', { name: texts.navDashboard }));

    expect(await screen.findByTestId('net-capital')).toHaveTextContent('800,00 zł');
    expect(screen.getByText('Ostatnia wycena: 16.12.2026')).toBeInTheDocument();

    // Shares unchanged (75% / 25%)
    const updatedTable = screen.getByRole('table', { name: texts.allocationByClassesCaption });
    expect(within(updatedTable).getByText('75,00%')).toBeInTheDocument();
    expect(within(updatedTable).getByText('25,00%')).toBeInTheDocument();

    // Outside chart: negative holding with value-negative and unvalued holding
    const outsideHeading = screen.getByRole('heading', { level: 3, name: texts.outsideChartTitle });
    const outsideSection = outsideHeading.closest('section');
    expect(outsideSection).not.toBeNull();
    const scopedOutside = within(outsideSection!);
    expect(scopedOutside.getByText('Karta kredytowa')).toBeInTheDocument();
    const negAmount = scopedOutside.getByText('-200,00 zł');
    expect(negAmount).toHaveClass('value-negative');
    expect(scopedOutside.getByText(texts.negativeValuesNote)).toBeInTheDocument();
    expect(scopedOutside.getByText('Bez wyceny: Portfel sprzętowy')).toBeInTheDocument();

    // Remount with the same dbName and verify persistence
    unmount();
    render(<App dbName={dbName} />);

    expect(await screen.findByTestId('net-capital')).toHaveTextContent('800,00 zł');
    expect(await screen.findByTestId('allocation-chart')).toBeInTheDocument();
    expect(screen.getByText('Ostatnia wycena: 16.12.2026')).toBeInTheDocument();
    expect(screen.getByText('75,00%')).toBeInTheDocument();
    expect(screen.getByText('25,00%')).toBeInTheDocument();
    expect(screen.getByText('Bez wyceny: Portfel sprzętowy')).toBeInTheDocument();
  });

  it('shows a hint after one valuation day and net capital over time after two', async () => {
    const user = userEvent.setup();
    render(<App dbName={nextDbName()} />);

    await user.click(await screen.findByRole('button', { name: texts.goToClassesButton }));
    await addHoldingInClass(user, 'Akcje', 'ETF Global');
    await addValuationToHolding(user, 'ETF Global', '750,00', '2026-12-10');
    await user.click(screen.getByRole('button', { name: texts.navDashboard }));
    expect(await screen.findByText(texts.capitalHistoryHint)).toBeInTheDocument();
    expect(screen.queryByTestId('capital-history')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: texts.navClasses }));
    await addHoldingInClass(user, 'Gotówka', 'Karta kredytowa');
    await addValuationToHolding(user, 'Karta kredytowa', '-200,00', '2026-12-16');
    await user.click(screen.getByRole('button', { name: texts.navDashboard }));

    const table = await screen.findByRole('table', { name: texts.capitalHistoryTitle });
    expect(screen.getByTestId('capital-history')).toBeInTheDocument();
    expect(screen.queryByText(texts.capitalHistoryHint)).not.toBeInTheDocument();
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map((row) => row.textContent?.replace(/\s/g, ' '))).toEqual([
      '10.12.2026750,00 zł',
      '16.12.2026550,00 zł',
    ]);
  });

  it('shows role="alert" with unknownError instead of loading when snapshot fails (A3)', async () => {
    serviceOverrides.current.listValuations = vi.fn().mockRejectedValue(new Error('read failed'));

    render(<App dbName={nextDbName()} />);

    expect(await screen.findByRole('alert')).toHaveTextContent(texts.unknownError);
    expect(screen.queryByText(texts.loading)).not.toBeInTheDocument();
  });
});
