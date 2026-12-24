import 'fake-indexeddb/auto';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BACKUP_FORMAT, BACKUP_SCHEMA_VERSION, serializeBackup } from '../domain';
import { makeSyntheticBackupData, makeSyntheticCapitalData } from '../domain/backup/test-fixtures';
import { App } from './App';
import { formatLocalDateTime, texts } from './texts';

function deleteDb(name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve();
  });
}

function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

describe('formatLocalDateTime', () => {
  it('formats UTC timestamp in the given timeZone and returns null for invalid input', () => {
    expect(formatLocalDateTime('2026-12-19T23:30:00.000Z', 'Europe/Warsaw')).toBe('20.12.2026');
    expect(formatLocalDateTime('nie-data')).toBeNull();
  });
});

describe('BackupScreen (via App)', () => {
  const createdDbs: string[] = [];

  afterEach(async () => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    cleanup();
    while (createdDbs.length > 0) {
      const name = createdDbs.pop()!;
      await deleteDb(name);
    }
  });

  async function renderBackupScreen() {
    const user = userEvent.setup();
    const dbName = `capital-test-${crypto.randomUUID()}`;
    createdDbs.push(dbName);

    render(<App dbName={dbName} />);
    await screen.findByRole('heading', { level: 2, name: texts.dashboardTitle });
    await user.click(screen.getByRole('button', { name: texts.navBackup }));
    await screen.findByRole('heading', { level: 2, name: texts.backupTitle });
    return { user, dbName };
  }

  it('downloads backup file with today filename and shows status message', async () => {
    const { user } = await renderBackupScreen();
    const expectedName = `capital-backup-${localToday()}.json`;

    const createObjectURLSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-url');
    const revokeObjectURLSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    let clickedDownload = '';
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clickedDownload = this.download;
    });

    await user.click(screen.getByRole('button', { name: texts.downloadBackupButton }));

    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent(`Pobrano plik ${expectedName}.`);
    expect(createObjectURLSpy).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(clickedDownload).toBe(expectedName);
    expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:mock-url');
  });

  it('shows preview with pluralized counts after uploading valid file without changing data until confirmed', async () => {
    const { user } = await renderBackupScreen();
    const synthetic = makeSyntheticCapitalData();
    const json = serializeBackup(synthetic, '2026-12-20T10:00:00.000Z');
    const file = new File([json], 'kopia.json', { type: 'application/json' });

    const input = screen.getByLabelText(texts.importFileLabel);
    await user.upload(input, file);

    expect(
      await screen.findByText(/Kopia z dnia 20\.12\.2026: 2 klasy, 3 pozycje, 4 wyceny\./),
    ).toBeInTheDocument();
    expect(screen.queryByText(/budżet:/)).not.toBeInTheDocument();
    expect(
      screen.getByText(/Wczytanie zastąpi wszystkie obecne dane \(4 klasy, 0 pozycji, 0 wycen\)\./),
    ).toBeInTheDocument();

    // Dane w aplikacji nie zostały jeszcze zmienione
    await user.click(screen.getByRole('button', { name: texts.navClasses }));
    expect(await screen.findByRole('heading', { name: 'Akcje' })).toBeInTheDocument();
    expect(screen.queryByText('Fundusz A')).not.toBeInTheDocument();
  });

  it('pluralizes 1 class, 2 holdings, 5 valuations correctly in preview (C3)', async () => {
    const { user } = await renderBackupScreen();
    const base = makeSyntheticBackupData();
    const oneClass = base.assetClasses[0]!;
    const twoHoldings = base.holdings
      .filter((h) => h.assetClassId === oneClass.id)
      .slice(0, 2)
      .map((h) => ({ ...h, assetClassId: oneClass.id }));
    const fiveValuations = Array.from({ length: 5 }, (_, idx) => ({
      id: `v-${idx}`,
      holdingId: twoHoldings[0]!.id,
      date: `2026-12-0${idx + 1}`,
      amountMinor: 10000 + idx * 100,
      currency: 'PLN' as const,
      createdAt: '2026-12-10T10:00:00.000Z',
      updatedAt: '2026-12-10T10:00:00.000Z',
    }));
    const json = serializeBackup(
      {
        settings: base.settings,
        assetClasses: [oneClass],
        holdings: twoHoldings,
        valuations: fiveValuations,
        budgetCategories: [],
        budgetPlanEntries: [],
        transactions: [],
        importBatches: [],
      },
      '2026-12-20T10:00:00.000Z',
    );
    const file = new File([json], 'kopia-1-2-5.json', { type: 'application/json' });

    await user.upload(screen.getByLabelText(texts.importFileLabel), file);

    expect(await screen.findByText(/1 klasa, 2 pozycje, 5 wycen/)).toBeInTheDocument();
  });

  it('adds the budget part to the preview: 1 kategoria, 2 wpisy planu, 5 transakcji', async () => {
    const { user } = await renderBackupScreen();
    const base = makeSyntheticBackupData();
    const category = base.budgetCategories[0]!;
    const planEntries = ['2026-01', '2026-02'].map((month, idx) => ({
      ...base.budgetPlanEntries[0]!,
      id: `p-${idx}`,
      categoryId: category.id,
      month,
    }));
    const transactions = Array.from({ length: 5 }, (_, idx) => ({
      ...base.transactions[0]!,
      id: `t-${idx}`,
      categoryId: category.id,
      kind: category.kind,
      date: `2026-01-0${idx + 1}`,
    }));
    const json = serializeBackup(
      {
        ...base,
        budgetCategories: [category],
        budgetPlanEntries: planEntries,
        transactions,
      },
      '2026-12-20T10:00:00.000Z',
    );
    const file = new File([json], 'kopia-budzet.json', { type: 'application/json' });

    await user.upload(screen.getByLabelText(texts.importFileLabel), file);

    expect(
      await screen.findByText(
        /2 klasy, 3 pozycje, 4 wyceny; budżet: 1 kategoria, 2 wpisy planu, 5 transakcji\./,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Wczytanie zastąpi wszystkie obecne dane \(4 klasy, 0 pozycji, 0 wycen\)\./),
    ).toBeInTheDocument();
  });

  it('replaces data on confirm and shows restored holdings in Klasy i pozycje', async () => {
    const { user } = await renderBackupScreen();
    const synthetic = makeSyntheticBackupData();
    const json = serializeBackup(synthetic, '2026-12-20T10:00:00.000Z');
    const file = new File([json], 'kopia.json', { type: 'application/json' });

    await user.upload(screen.getByLabelText(texts.importFileLabel), file);
    await screen.findByRole('button', { name: texts.replaceDataButton });
    await user.click(screen.getByRole('button', { name: texts.replaceDataButton }));

    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent(texts.importSuccess);

    await user.click(screen.getByRole('button', { name: texts.navClasses }));
    expect(await screen.findByRole('heading', { name: 'Klasa A' })).toBeInTheDocument();
    expect(screen.getByText('Fundusz A')).toBeInTheDocument();
    expect(screen.getByText('Lokata B')).toBeInTheDocument();
  });

  it('cancels preview without changing data and hides preview', async () => {
    const { user } = await renderBackupScreen();
    const synthetic = makeSyntheticBackupData();
    const json = serializeBackup(synthetic, '2026-12-20T10:00:00.000Z');
    const file = new File([json], 'kopia.json', { type: 'application/json' });

    await user.upload(screen.getByLabelText(texts.importFileLabel), file);
    const cancelBtn = await screen.findByRole('button', { name: texts.cancelButton });
    await user.click(cancelBtn);

    expect(screen.queryByRole('button', { name: texts.replaceDataButton })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: texts.navClasses }));
    expect(await screen.findByRole('heading', { name: 'Akcje' })).toBeInTheDocument();
    expect(screen.queryByText('Fundusz A')).not.toBeInTheDocument();
  });

  it('shows alert for invalid JSON file', async () => {
    const { user } = await renderBackupScreen();
    const file = new File(['nie json'], 'zepsuty.json', { type: 'application/json' });

    await user.upload(screen.getByLabelText(texts.importFileLabel), file);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(texts.importErrorTitle);
    expect(alert).toHaveTextContent('Plik nie jest poprawnym plikiem JSON.');
  });

  it('caps error list at 10 items and shows pluralized remaining count for 12 invalid amounts', async () => {
    const { user } = await renderBackupScreen();
    const base = makeSyntheticBackupData();
    const valuations = Array.from({ length: 12 }, (_, idx) => ({
      id: `val-${idx}`,
      holdingId: 'holding-1',
      date: '2026-02-01',
      amountMinor: 10.5,
      currency: 'PLN',
      createdAt: '2026-02-01T10:00:00.000Z',
      updatedAt: '2026-02-01T10:00:00.000Z',
    }));
    const raw = {
      format: BACKUP_FORMAT,
      schemaVersion: BACKUP_SCHEMA_VERSION,
      exportedAt: '2026-12-20T10:00:00.000Z',
      data: {
        ...base,
        valuations,
      },
    };
    const file = new File([JSON.stringify(raw)], 'many-errors.json', {
      type: 'application/json',
    });

    await user.upload(screen.getByLabelText(texts.importFileLabel), file);

    const alert = await screen.findByRole('alert');
    const items = within(alert).getAllByRole('listitem');
    expect(items).toHaveLength(10);
    expect(alert).toHaveTextContent('…i jeszcze 2 problemy');
  });

  it('rejects files larger than 10 MB without reading file text', async () => {
    const { user } = await renderBackupScreen();
    const file = new File(['{}'], 'huge.json', { type: 'application/json' });
    Object.defineProperty(file, 'size', { value: 10 * 1024 * 1024 + 1 });
    const textSpy = vi.spyOn(file, 'text');

    await user.upload(screen.getByLabelText(texts.importFileLabel), file);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(texts.importErrorTitle);
    expect(alert).toHaveTextContent('Plik jest za duży (maks. 10 MB).');
    expect(textSpy).not.toHaveBeenCalled();
  });

  it('requests persistent storage on button click and shows persisted message when granted (D1)', async () => {
    const persistMock = vi.fn(async () => true);
    const persistedMock = vi.fn(async () => false);
    vi.stubGlobal('navigator', {
      ...navigator,
      storage: {
        persisted: persistedMock,
        persist: persistMock,
      },
    });

    const { user } = await renderBackupScreen();

    expect(persistMock).not.toHaveBeenCalled();
    const protectBtn = await screen.findByRole('button', {
      name: texts.persistenceRequestButton,
    });
    await user.click(protectBtn);

    expect(persistMock).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(texts.persistencePersisted)).toBeInTheDocument();
  });
});
