import 'fake-indexeddb/auto';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { err, ok, type RawWorkbook } from '../domain';
import { App } from './App';
import { budgetTexts, importIssueText, importTexts, texts } from './texts';

const parseMock = vi.hoisted(() => ({ fn: vi.fn() }));

vi.mock('../app', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../app')>();
  return { ...actual, parseImportFile: (file: File) => parseMock.fn(file) as unknown };
});

function deleteDb(name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve();
  });
}

type User = ReturnType<typeof userEvent.setup>;

const WORKBOOK: RawWorkbook = {
  source: 'xlsx',
  fileName: 'plan.xlsx',
  sheets: [
    { name: 'Budget Planning', rows: [['Income', 'Jan', 'Feb']] },
    {
      name: 'Budget Tracking',
      rows: [
        ['Budget Tracking', null, null, null, null],
        [null, null, null, null, null],
        ['Date', 'Type', 'Category', 'Amount', 'Details'],
        ['2026-12-01', 'Expense', 'Wydatek A', 12.5, 'Pozycja A'],
        ['2026-12-02', 'Income', 'Wpływ A', 5000, null],
        ['31.02.2026', 'Expense', 'Wydatek A', 10, null],
        ['2026-12-03', 'Expense', 'Wydatek B', -20, null],
      ],
    },
  ],
};

function count(label: string): string | null {
  const report = screen.getByRole('region', { name: importTexts.reportTitle });
  const term = within(report).getByText(label, { selector: 'dt' });
  return term.nextElementSibling?.textContent ?? null;
}

describe('BudgetImportSection (via App)', () => {
  const createdDbs: string[] = [];
  let downloads: string[];

  beforeEach(() => {
    downloads = [];
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-url');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloads.push(this.download);
    });
    parseMock.fn.mockReset();
    parseMock.fn.mockResolvedValue(ok(WORKBOOK));
  });

  afterEach(async () => {
    cleanup();
    vi.restoreAllMocks();
    while (createdDbs.length > 0) {
      await deleteDb(createdDbs.pop()!);
    }
  });

  async function openImport(): Promise<{ user: User }> {
    const user = userEvent.setup();
    const dbName = `capital-test-${crypto.randomUUID()}`;
    createdDbs.push(dbName);
    render(<App dbName={dbName} />);
    await screen.findByRole('heading', { level: 2, name: texts.dashboardTitle });
    await user.click(screen.getByRole('button', { name: texts.navBudget }));
    await user.click(screen.getByRole('button', { name: importTexts.tab }));
    await screen.findByText(importTexts.batchesEmpty);
    return { user };
  }

  async function upload(user: User, name = 'plan.xlsx'): Promise<void> {
    await user.upload(screen.getByLabelText(importTexts.fileLabel), new File(['x'], name));
  }

  it('imports valid rows after downloading a backup and shows them in Transakcje', async () => {
    const { user } = await openImport();
    await upload(user);

    expect(await screen.findByLabelText(importTexts.sheetLabel)).toHaveDisplayValue(
      'Budget Tracking',
    );
    expect(screen.getByLabelText(importTexts.headerRowLabel)).toHaveDisplayValue('3');
    expect(screen.getByLabelText(importTexts.fieldLabels.amount)).toHaveDisplayValue('D: Amount');

    await screen.findByRole('region', { name: importTexts.reportTitle });
    expect(count(importTexts.countDataRows)).toBe('4');
    expect(count(importTexts.countValid)).toBe('2');
    expect(count(importTexts.countInvalid)).toBe('2');
    expect(screen.getByText(importIssueText(6, 'date', 'invalidDate'))).toBeInTheDocument();
    expect(screen.getByText(importIssueText(7, 'amount', 'mustBePositive'))).toBeInTheDocument();

    await user.click(screen.getByLabelText(importTexts.absoluteLabel));
    expect(count(importTexts.countValid)).toBe('3');

    await user.click(screen.getByRole('button', { name: 'Importuj 3 transakcje' }));

    const status = await screen.findByText(/Zaimportowano: 3 transakcje, nowe kategorie: 3/);
    expect(downloads).toHaveLength(1);
    expect(downloads[0]).toMatch(/^capital-backup-\d{4}-\d{2}-\d{2}\.json$/);
    expect(status).toHaveTextContent(downloads[0]!);
    expect(screen.queryByRole('region', { name: importTexts.reportTitle })).not.toBeInTheDocument();
    expect(await screen.findByText('plan.xlsx')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: budgetTexts.tabTransactions }));
    expect(await screen.findByText('Pozycja A')).toBeInTheDocument();
  });

  it('shows a message for an unreadable file', async () => {
    parseMock.fn.mockResolvedValue(err('unreadable'));
    const { user } = await openImport();
    await upload(user, 'uszkodzony.xlsx');
    expect(await screen.findByRole('alert')).toHaveTextContent(importTexts.parseErrors.unreadable);
    expect(screen.queryByLabelText(importTexts.headerRowLabel)).not.toBeInTheDocument();
  });

  it('asks for the missing columns when the header is not recognized', async () => {
    parseMock.fn.mockResolvedValue(
      ok({
        source: 'csv',
        fileName: 'eksport.csv',
        sheets: [
          {
            name: 'eksport',
            rows: [
              ['a', 'b'],
              ['1', '2'],
            ],
          },
        ],
      }),
    );
    const { user } = await openImport();
    await upload(user, 'eksport.csv');
    expect(await screen.findByRole('alert')).toHaveTextContent(importTexts.mappingIncomplete);
    expect(screen.queryByRole('region', { name: importTexts.reportTitle })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(importTexts.sheetLabel)).not.toBeInTheDocument();
  });

  it('recalculates the report when a category is skipped', async () => {
    const { user } = await openImport();
    await upload(user);
    await screen.findByRole('region', { name: importTexts.reportTitle });

    await user.selectOptions(
      screen.getByLabelText(`${importTexts.categoryActionHeader}: Wydatek A`),
      importTexts.skipOption,
    );
    expect(count(importTexts.countSkipped)).toBe('2');
    expect(count(importTexts.countValid)).toBe('1');
    expect(screen.getByRole('button', { name: 'Importuj 1 transakcja' })).toBeEnabled();
  });

  it('undoes an import after confirmation', async () => {
    const { user } = await openImport();
    await upload(user);
    await user.click(await screen.findByRole('button', { name: 'Importuj 2 transakcje' }));
    await screen.findByText(/Zaimportowano/);

    const undo = await screen.findByRole('button', { name: /^Cofnij import plan\.xlsx z / });
    await user.click(undo);
    const confirm = screen.getByRole('group', { name: importTexts.undoButton });
    expect(confirm).toHaveTextContent('Usunie 2 transakcje z tej paczki');
    await user.click(within(confirm).getByRole('button', { name: importTexts.undoCancelButton }));
    await user.click(screen.getByRole('button', { name: /^Cofnij import plan\.xlsx z / }));
    await user.click(screen.getByRole('button', { name: importTexts.undoConfirmButton }));

    expect(await screen.findByText(/Cofnięto import: usunięto 2 transakcje/)).toBeInTheDocument();
    expect(await screen.findByText(importTexts.batchesEmpty)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: budgetTexts.tabTransactions }));
    expect(screen.queryByText('Pozycja A')).not.toBeInTheDocument();
  });
});
