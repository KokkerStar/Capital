import 'fake-indexeddb/auto';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { err, ok, type RawWorkbook } from '../domain';
import { App } from './App';
import {
  budgetTexts,
  importIssueText,
  importTexts,
  planImportButton,
  planImportIssueText,
  planImportReplaceText,
  planImportTexts,
  planPasteTexts,
  texts,
} from './texts';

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

/** Nazwy kategorii z podglądu planu, bez nagłówków grup i sum. */
function categoryNames(card: HTMLElement): (string | null | undefined)[] {
  return [...card.querySelectorAll('.plan-import-status')].map(
    (status) => status.previousSibling?.textContent,
  );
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

  describe('plan (T27)', () => {
    const YEAR = new Date().getFullYear();
    const PLAN_WORKBOOK: RawWorkbook = {
      source: 'xlsx',
      fileName: 'plan.xlsx',
      sheets: [
        WORKBOOK.sheets[1]!,
        {
          name: 'Budget Planning',
          rows: [
            ['Income', `${YEAR}-01-01`, `${YEAR}-02-01`, `${YEAR}-03-01`, YEAR],
            ['Wpływ A', 1000, 1000, null, 2000],
            ['Total', 1000, 1000, 0, 2000],
            ['Expenses', `${YEAR}-01-01`, `${YEAR}-02-01`, `${YEAR}-03-01`, YEAR],
            ['Wydatek A', 250.5, -1, null, 249.5],
            ['Wydatek B', null, null, null, 0],
          ],
        },
      ],
    };

    async function openPlanPreview(): Promise<{ user: User; card: HTMLElement }> {
      parseMock.fn.mockResolvedValue(ok(PLAN_WORKBOOK));
      const { user } = await openImport();
      await upload(user);
      await user.click(await screen.findByRole('button', { name: planImportTexts.targetPlan }));
      return { user, card: await screen.findByRole('region', { name: planImportTexts.title }) };
    }

    it('previews the plan sheet without transaction columns and imports it', async () => {
      const { user, card } = await openPlanPreview();
      expect(screen.getByLabelText(importTexts.sheetLabel)).toHaveDisplayValue('Budget Planning');
      expect(screen.queryByLabelText(importTexts.headerRowLabel)).toBeNull();
      expect(categoryNames(card)).toEqual(['Wpływ A', 'Wydatek A', 'Wydatek B']);
      expect(
        within(card).getByText(
          planImportIssueText({ row: 5, code: 'negative', month: `${YEAR}-02` }),
        ),
      ).toBeInTheDocument();

      await user.click(within(card).getByLabelText(planImportTexts.skipEmpty));
      expect(categoryNames(card)).toEqual(['Wpływ A', 'Wydatek A']);
      await user.click(within(card).getByRole('button', { name: planImportButton(3, YEAR) }));

      expect(await screen.findByText(/Zapisano plan .* 3 kwoty, nowe kategorie: 2/)).toBeVisible();
      expect(downloads).toHaveLength(1);

      await user.click(screen.getByRole('button', { name: budgetTexts.tabPlan }));
      await user.click(await screen.findByRole('button', { name: budgetTexts.planRangeYear }));
      const row = (await screen.findByRole('rowheader', { name: 'Wydatek A' })).closest('tr')!;
      expect(row.textContent!.replace(/\s/g, ' ')).toContain('250,50 zł');
    });

    it('warns about amounts that the second import would replace', async () => {
      const { user, card } = await openPlanPreview();
      await user.click(within(card).getByRole('button', { name: planImportButton(3, YEAR) }));
      await screen.findByText(/Zapisano plan/);

      const changed = structuredClone(PLAN_WORKBOOK);
      changed.sheets[1]!.rows[1]![1] = 1500;
      parseMock.fn.mockResolvedValue(ok(changed));
      await upload(user);
      await user.click(await screen.findByRole('button', { name: planImportTexts.targetPlan }));
      expect(await screen.findByText(planImportReplaceText(1))).toBeInTheDocument();
      expect(screen.getAllByText(planImportTexts.statusExisting)).toHaveLength(3);
    });
  });

  describe('pasted plan (T28)', () => {
    const YEAR = new Date().getFullYear();

    it('imports a pasted table into the chosen group and month', async () => {
      const { user } = await openImport();
      const field = screen.getByLabelText(planPasteTexts.fieldLabel);
      await user.click(field);
      await user.paste('Wpływ A\t1,125\t-\nWpływ B\t50\t85');

      await user.selectOptions(screen.getByLabelText(planPasteTexts.kindLabel), 'income');
      await user.selectOptions(screen.getByLabelText(planPasteTexts.firstMonthLabel), 'luty');
      const card = screen.getByRole('region', { name: planImportTexts.title });
      expect(categoryNames(card)).toEqual(['Wpływ A', 'Wpływ B']);
      await user.click(within(card).getByRole('button', { name: planImportButton(3, YEAR) }));

      expect(await screen.findByText(/Zapisano plan .* 3 kwoty, nowe kategorie: 2/)).toBeVisible();
      expect(downloads).toHaveLength(1);
      expect(field).toHaveValue('');

      await user.click(screen.getByRole('button', { name: budgetTexts.tabPlan }));
      await user.click(await screen.findByRole('button', { name: budgetTexts.planRangeYear }));
      const row = (await screen.findByRole('rowheader', { name: 'Wpływ A' })).closest('tr')!;
      expect(row.querySelectorAll('td')[1]!.textContent!.replace(/\s/g, ' ')).toBe('1125,00 zł');
    });

    it('asks only for what the table does not say and explains unusable text', async () => {
      const { user } = await openImport();
      const field = screen.getByLabelText(planPasteTexts.fieldLabel);
      await user.click(field);
      await user.paste('Wydatki\tsty\tlut\nWydatek A\t1\t2');
      expect(screen.queryByLabelText(planPasteTexts.kindLabel)).toBeNull();
      expect(screen.queryByLabelText(planPasteTexts.firstMonthLabel)).toBeNull();
      expect(screen.getByRole('button', { name: planImportButton(2, YEAR) })).toBeEnabled();

      await user.clear(field);
      await user.paste('1\t2');
      expect(screen.getByRole('alert')).toHaveTextContent(planPasteTexts.notRecognized);
    });
  });
});
