import {
  BASE_CURRENCY,
  backupFileName,
  compareIsoDate,
  countBackup,
  defaultBudgetSettings,
  err,
  isDuplicateCategoryName,
  isIsoDate,
  ok,
  parseBackup,
  serializeBackup,
  validateAssetClass,
  validateBudgetCategory,
  validateBudgetSettings,
  categoryLink,
  categoryKeyId,
  suggestCategoryResolutions,
  validatePlanEntry,
  validateTransaction,
  validateHolding,
  validateValuation,
  type AppSettings,
  type AssetClass,
  type AssetClassInput,
  type BackupCounts,
  type BackupFile,
  type BackupIssue,
  type BudgetCategory,
  type BudgetCategoryInput,
  type BudgetKind,
  type CapitalLink,
  type BudgetPlanEntry,
  type BudgetSettings,
  type BudgetValidationIssue,
  type CategoryResolution,
  type ImportBatch,
  type PlanImportCategory,
  type PlanProposalAmount,
  type TransactionImportReport,
  type Holding,
  type HoldingInput,
  type IsoDate,
  type IsoMonth,
  type Result,
  type Transaction,
  type ValidationIssue,
  type Valuation,
  type ValuationInput,
} from '../domain';
import {
  deleteAssetClass,
  deleteBudgetCategory,
  deleteHolding,
  getAssetClassUsage,
  getCategoryUsage,
  getHoldingUsage,
  deletePlanEntry,
  deleteTransaction,
  deleteValuation,
  exportAll,
  getAssetClass,
  getBudgetCategory,
  getHolding,
  getPlanEntry,
  getTransaction,
  getSettings,
  listAssetClasses,
  listBudgetCategories,
  listHoldings,
  listPlanEntries,
  listTransactions,
  listValuations,
  putAssetClass,
  putBudgetCategories,
  putBudgetCategory,
  putHolding,
  putHoldingWithValuation,
  putPlanEntry,
  putTransaction,
  putSettings,
  putValuation,
  replaceAll,
  commitImportBatch,
  commitPlanEntries,
  deleteImportBatch,
  listImportBatches,
  type CapitalDatabase,
  type ImportBatchDeletion,
  type AssetClassUsage,
  type CategoryUsage,
  type DeletionResult,
  type HoldingUsage,
} from '../storage';

export type { AssetClassUsage, CategoryUsage, DeletionResult, HoldingUsage };

export interface AppDeps {
  now: () => string;
  newId: () => string;
  today: () => IsoDate;
}

export type ValuationDraft = { date: IsoDate; amountMinor: number };

/** `initialAmountMinor` = pierwsza wycena z dzisiejszą datą, zapisana razem z pozycją (D41). */
export type NewHoldingDraft = Omit<HoldingInput, 'currency'> & { initialAmountMinor?: number };

export type CommandResult<T> = Result<T, ValidationIssue[]>;
export type BudgetCommandResult<T> = Result<T, BudgetValidationIssue[]>;

export type TransactionDraft = {
  date: IsoDate;
  kind: BudgetKind;
  categoryId: string;
  amountMinor: number;
  details?: string;
};

export interface ImportPreview {
  file: BackupFile;
  incoming: BackupCounts;
  current: BackupCounts;
}

export interface TransactionImportCommit {
  report: TransactionImportReport;
  resolutions: ReadonlyMap<string, CategoryResolution>;
  source: 'xlsx' | 'csv';
  fileName: string;
  /** Nazwa pliku kopii zapasowej pobranej przed zapisem (D23). */
  backupRef: string;
  skipDuplicates: boolean;
}

export type TransactionImportError = 'nothingToImport' | 'staleCategories' | 'invalidDraft';

export interface PlanImportCommit {
  year: number;
  categories: readonly PlanImportCategory[];
}

export interface PlanImportSummary {
  entries: number;
  categories: number;
}

export type PlanImportError = 'nothingToImport' | 'invalidDraft';

export interface PlanProposalCommit {
  year: number;
  amounts: readonly PlanProposalAmount[];
}

export type PlanProposalError = 'nothingToSave' | 'invalidDraft';

export interface CapitalService {
  listAssetClasses(opts?: { includeArchived?: boolean }): Promise<AssetClass[]>;
  createAssetClass(input: AssetClassInput): Promise<CommandResult<AssetClass>>;
  updateAssetClass(id: string, input: AssetClassInput): Promise<CommandResult<AssetClass>>;
  setAssetClassArchived(id: string, archived: boolean): Promise<AssetClass>;

  listHoldings(opts?: { assetClassId?: string; includeArchived?: boolean }): Promise<Holding[]>;
  createHolding(input: NewHoldingDraft): Promise<CommandResult<Holding>>;
  updateHolding(id: string, input: Omit<HoldingInput, 'currency'>): Promise<CommandResult<Holding>>;
  setHoldingArchived(id: string, archived: boolean): Promise<Holding>;

  listValuations(opts?: { holdingId?: string }): Promise<Valuation[]>;
  addValuation(holdingId: string, input: ValuationDraft): Promise<CommandResult<Valuation>>;
  updateValuation(id: string, input: ValuationDraft): Promise<CommandResult<Valuation>>;
  deleteValuation(id: string): Promise<void>;

  getSettings(): Promise<AppSettings>;

  listBudgetCategories(opts?: { includeArchived?: boolean }): Promise<BudgetCategory[]>;
  createBudgetCategory(input: BudgetCategoryInput): Promise<BudgetCommandResult<BudgetCategory>>;
  renameBudgetCategory(id: string, name: string): Promise<BudgetCommandResult<BudgetCategory>>;
  setBudgetCategoryArchived(
    id: string,
    archived: boolean,
  ): Promise<BudgetCommandResult<BudgetCategory>>;
  moveBudgetCategory(id: string, direction: 'up' | 'down'): Promise<void>;
  getBudgetSettings(): Promise<BudgetSettings>;
  updateBudgetSettings(input: BudgetSettings): Promise<BudgetCommandResult<BudgetSettings>>;

  listPlanEntries(opts: { year: number }): Promise<BudgetPlanEntry[]>;
  setPlanAmount(
    categoryId: string,
    month: IsoMonth,
    amountMinor: number,
  ): Promise<BudgetCommandResult<BudgetPlanEntry | null>>;

  setBudgetCategoryLink(
    id: string,
    link: CapitalLink | null,
  ): Promise<BudgetCommandResult<BudgetCategory>>;

  listTransactions(opts?: { from?: IsoDate; to?: IsoDate }): Promise<Transaction[]>;
  addTransaction(input: TransactionDraft): Promise<BudgetCommandResult<Transaction>>;
  updateTransaction(id: string, input: TransactionDraft): Promise<BudgetCommandResult<Transaction>>;
  deleteTransaction(id: string): Promise<void>;

  /** Trwałe usuwanie tylko elementów bez historii (D28). */
  getBudgetCategoryUsage(id: string): Promise<CategoryUsage>;
  getHoldingUsage(id: string): Promise<HoldingUsage>;
  getAssetClassUsage(id: string): Promise<AssetClassUsage>;
  deleteBudgetCategory(id: string): Promise<DeletionResult<CategoryUsage>>;
  deleteHolding(id: string): Promise<DeletionResult<HoldingUsage>>;
  deleteAssetClass(id: string): Promise<DeletionResult<AssetClassUsage>>;

  exportBackup(): Promise<{ fileName: string; json: string }>;
  previewImport(text: string): Promise<Result<ImportPreview, BackupIssue[]>>;
  importBackup(file: BackupFile): Promise<void>;

  commitTransactionImport(
    input: TransactionImportCommit,
  ): Promise<Result<ImportBatch, TransactionImportError>>;
  undoImportBatch(batchId: string): Promise<Result<ImportBatchDeletion, 'notFound'>>;
  listImportBatches(): Promise<ImportBatch[]>;

  /** Plan roczny z arkusza (D30): brakujące kategorie i kwoty > 0; reszta planu bez zmian. */
  commitPlanImport(input: PlanImportCommit): Promise<Result<PlanImportSummary, PlanImportError>>;

  /** Propozycja planu na rok (D35): podane kwoty > 0 w jednej transakcji; reszta planu bez zmian. */
  commitPlanProposal(
    input: PlanProposalCommit,
  ): Promise<Result<{ entries: number }, PlanProposalError>>;
}

export class NotFoundError extends Error {
  constructor(message = 'Record not found') {
    super(message);
    this.name = 'NotFoundError';
  }
}

const localToday = (): IsoDate => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const DEFAULT_DEPS: AppDeps = {
  now: () => new Date().toISOString(),
  newId: () => crypto.randomUUID(),
  today: localToday,
};

function nextOrder(items: ReadonlyArray<{ order: number }>): number {
  if (items.length === 0) {
    return 0;
  }
  let maxOrder = items[0]!.order;
  for (let i = 1; i < items.length; i += 1) {
    const order = items[i]!.order;
    if (order > maxOrder) {
      maxOrder = order;
    }
  }
  return maxOrder + 1;
}

async function validateHoldingWithActiveClass(
  db: CapitalDatabase,
  input: Omit<HoldingInput, 'currency'>,
): Promise<Result<HoldingInput, ValidationIssue[]>> {
  const validation = validateHolding({ ...input, currency: BASE_CURRENCY });
  const hasClassError =
    !validation.ok && validation.error.some((issue) => issue.field === 'assetClassId');

  let activeClassMissing = false;
  if (!hasClassError) {
    const assetClass = await getAssetClass(db, input.assetClassId);
    if (!assetClass || assetClass.archived) {
      activeClassMissing = true;
    }
  }

  if (!validation.ok || activeClassMissing) {
    const issues: ValidationIssue[] = validation.ok ? [] : [...validation.error];
    if (activeClassMissing) {
      issues.push({ field: 'assetClassId', code: 'required' });
    }
    return err(issues);
  }

  return validation;
}

function validateValuationDraft(
  input: ValuationDraft,
  currency: string,
  today: () => IsoDate,
): Result<ValuationInput, ValidationIssue[]> {
  const validation = validateValuation(
    { date: input.date, amountMinor: input.amountMinor, currency },
    { currency },
  );
  const isFutureDate = isIsoDate(input.date) && compareIsoDate(input.date, today()) > 0;

  if (!validation.ok || isFutureDate) {
    const issues: ValidationIssue[] = validation.ok ? [] : [...validation.error];
    if (isFutureDate) {
      issues.push({ field: 'date', code: 'futureDate' });
    }
    return err(issues);
  }

  return validation;
}

/**
 * Waliduje szkic transakcji (D19): kategoria musi być aktywna albo, przy edycji, równa obecnej.
 */
async function validateTransactionDraft(
  db: CapitalDatabase,
  input: TransactionDraft,
  currentCategoryId?: string,
): Promise<Result<TransactionDraft, BudgetValidationIssue[]>> {
  const candidate =
    input.categoryId.trim().length > 0 ? await getBudgetCategory(db, input.categoryId) : undefined;
  const allowed =
    candidate !== undefined && (!candidate.archived || candidate.id === currentCategoryId)
      ? candidate
      : undefined;

  const validation = validateTransaction({ ...input, currency: BASE_CURRENCY }, allowed);
  if (!validation.ok) {
    return validation;
  }
  const value: TransactionDraft = {
    date: validation.value.date,
    kind: validation.value.kind,
    categoryId: validation.value.categoryId,
    amountMinor: validation.value.amountMinor,
  };
  if (validation.value.details !== undefined) {
    value.details = validation.value.details;
  }
  return ok(value);
}

export function resolveAppDeps(deps?: Partial<AppDeps>): AppDeps {
  return {
    now: deps?.now ?? DEFAULT_DEPS.now,
    newId: deps?.newId ?? DEFAULT_DEPS.newId,
    today: deps?.today ?? DEFAULT_DEPS.today,
  };
}

export function createCapitalService(db: CapitalDatabase, deps?: Partial<AppDeps>): CapitalService {
  const resolvedDeps = resolveAppDeps(deps);

  return {
    async listAssetClasses(opts) {
      return listAssetClasses(db, opts);
    },

    async createAssetClass(input) {
      const validation = validateAssetClass(input);
      if (!validation.ok) {
        return validation;
      }

      const existing = await listAssetClasses(db, { includeArchived: true });
      const timestamp = resolvedDeps.now();
      const record: AssetClass = {
        id: resolvedDeps.newId(),
        name: validation.value.name,
        color: validation.value.color,
        order: nextOrder(existing),
        archived: false,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      await putAssetClass(db, record);
      return ok(record);
    },

    async updateAssetClass(id, input) {
      const existing = await getAssetClass(db, id);
      if (!existing) {
        throw new NotFoundError(`AssetClass "${id}" not found`);
      }

      const validation = validateAssetClass(input);
      if (!validation.ok) {
        return validation;
      }

      const updated: AssetClass = {
        ...existing,
        name: validation.value.name,
        color: validation.value.color,
        updatedAt: resolvedDeps.now(),
      };
      await putAssetClass(db, updated);
      return ok(updated);
    },

    async setAssetClassArchived(id, archived) {
      const existing = await getAssetClass(db, id);
      if (!existing) {
        throw new NotFoundError(`AssetClass "${id}" not found`);
      }

      const updated: AssetClass = {
        ...existing,
        archived,
        updatedAt: resolvedDeps.now(),
      };
      await putAssetClass(db, updated);
      return updated;
    },

    async listHoldings(opts) {
      return listHoldings(db, opts);
    },

    async createHolding({ initialAmountMinor, ...input }) {
      const validation = await validateHoldingWithActiveClass(db, input);
      const firstValuation =
        initialAmountMinor === undefined
          ? undefined
          : validateValuationDraft(
              { date: resolvedDeps.today(), amountMinor: initialAmountMinor },
              BASE_CURRENCY,
              resolvedDeps.today,
            );
      const valuationIssues = firstValuation && !firstValuation.ok ? firstValuation.error : [];
      if (!validation.ok) {
        return err([...validation.error, ...valuationIssues]);
      }
      if (valuationIssues.length > 0) {
        return err(valuationIssues);
      }

      const existing = await listHoldings(db, {
        assetClassId: validation.value.assetClassId,
        includeArchived: true,
      });
      const timestamp = resolvedDeps.now();
      const record: Holding = {
        id: resolvedDeps.newId(),
        assetClassId: validation.value.assetClassId,
        name: validation.value.name,
        currency: validation.value.currency,
        order: nextOrder(existing),
        archived: false,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      if (validation.value.note !== undefined) {
        record.note = validation.value.note;
      }
      if (firstValuation?.ok) {
        await putHoldingWithValuation(db, record, {
          id: resolvedDeps.newId(),
          holdingId: record.id,
          date: firstValuation.value.date,
          amountMinor: firstValuation.value.amountMinor,
          currency: firstValuation.value.currency,
          createdAt: timestamp,
          updatedAt: timestamp,
        });
      } else {
        await putHolding(db, record);
      }
      return ok(record);
    },

    async updateHolding(id, input) {
      const existing = await getHolding(db, id);
      if (!existing) {
        throw new NotFoundError(`Holding "${id}" not found`);
      }

      const validation = await validateHoldingWithActiveClass(db, input);
      if (!validation.ok) {
        return validation;
      }

      const updated: Holding = {
        ...existing,
        assetClassId: validation.value.assetClassId,
        name: validation.value.name,
        currency: validation.value.currency,
        updatedAt: resolvedDeps.now(),
      };
      if (validation.value.note !== undefined) {
        updated.note = validation.value.note;
      } else {
        delete updated.note;
      }
      await putHolding(db, updated);
      return ok(updated);
    },

    async setHoldingArchived(id, archived) {
      const existing = await getHolding(db, id);
      if (!existing) {
        throw new NotFoundError(`Holding "${id}" not found`);
      }

      const updated: Holding = {
        ...existing,
        archived,
        updatedAt: resolvedDeps.now(),
      };
      await putHolding(db, updated);
      return updated;
    },

    async listValuations(opts) {
      return listValuations(db, opts);
    },

    async addValuation(holdingId, input) {
      const holding = await getHolding(db, holdingId);
      if (!holding) {
        throw new NotFoundError(`Holding "${holdingId}" not found`);
      }

      const assetClass = await getAssetClass(db, holding.assetClassId);
      if (holding.archived || !assetClass || assetClass.archived) {
        return err([{ field: 'holdingId', code: 'required' }]);
      }

      const validation = validateValuationDraft(input, holding.currency, resolvedDeps.today);
      if (!validation.ok) {
        return validation;
      }

      const timestamp = resolvedDeps.now();
      const record: Valuation = {
        id: resolvedDeps.newId(),
        holdingId: holding.id,
        date: validation.value.date,
        amountMinor: validation.value.amountMinor,
        currency: validation.value.currency,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      await putValuation(db, record);
      return ok(record);
    },

    async updateValuation(id, input) {
      const existing = (await listValuations(db)).find((valuation) => valuation.id === id);
      if (!existing) {
        throw new NotFoundError(`Valuation "${id}" not found`);
      }

      const validation = validateValuationDraft(input, existing.currency, resolvedDeps.today);
      if (!validation.ok) {
        return validation;
      }

      const updated: Valuation = {
        ...existing,
        date: validation.value.date,
        amountMinor: validation.value.amountMinor,
        updatedAt: resolvedDeps.now(),
      };
      await putValuation(db, updated);
      return ok(updated);
    },

    async deleteValuation(id) {
      const existing = (await listValuations(db)).find((valuation) => valuation.id === id);
      if (!existing) {
        throw new NotFoundError(`Valuation "${id}" not found`);
      }

      await deleteValuation(db, id);
    },

    async getSettings() {
      const settings = await getSettings(db);
      if (!settings) {
        throw new NotFoundError('AppSettings record not found');
      }
      return settings;
    },

    async listBudgetCategories(opts) {
      return listBudgetCategories(db, opts);
    },

    async createBudgetCategory(input) {
      const validation = validateBudgetCategory(input);
      if (!validation.ok) {
        return validation;
      }

      const all = await listBudgetCategories(db, { includeArchived: true });
      const { kind, name } = validation.value;
      if (isDuplicateCategoryName(name, kind, all)) {
        return err([{ field: 'name', code: 'duplicateName' }]);
      }

      const timestamp = resolvedDeps.now();
      const record: BudgetCategory = {
        id: resolvedDeps.newId(),
        kind,
        name,
        order: nextOrder(all.filter((category) => category.kind === kind)),
        archived: false,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      await putBudgetCategory(db, record);
      return ok(record);
    },

    async renameBudgetCategory(id, name) {
      const existing = await getBudgetCategory(db, id);
      if (!existing) {
        throw new NotFoundError(`BudgetCategory "${id}" not found`);
      }

      const validation = validateBudgetCategory({ kind: existing.kind, name });
      if (!validation.ok) {
        return validation;
      }

      const all = await listBudgetCategories(db, { includeArchived: true });
      if (isDuplicateCategoryName(validation.value.name, existing.kind, all, id)) {
        return err([{ field: 'name', code: 'duplicateName' }]);
      }

      const updated: BudgetCategory = {
        ...existing,
        name: validation.value.name,
        updatedAt: resolvedDeps.now(),
      };
      await putBudgetCategory(db, updated);
      return ok(updated);
    },

    async setBudgetCategoryArchived(id, archived) {
      const existing = await getBudgetCategory(db, id);
      if (!existing) {
        throw new NotFoundError(`BudgetCategory "${id}" not found`);
      }

      if (!archived) {
        const all = await listBudgetCategories(db, { includeArchived: true });
        if (isDuplicateCategoryName(existing.name, existing.kind, all, id)) {
          return err([{ field: 'name', code: 'duplicateName' }]);
        }
      }

      const updated: BudgetCategory = {
        ...existing,
        archived,
        updatedAt: resolvedDeps.now(),
      };
      await putBudgetCategory(db, updated);
      return ok(updated);
    },

    async setBudgetCategoryLink(id, link) {
      const existing = await getBudgetCategory(db, id);
      if (!existing) {
        throw new NotFoundError(`BudgetCategory "${id}" not found`);
      }
      if (existing.kind !== 'savings') {
        return err([{ field: 'kind', code: 'kindMismatch' }]);
      }

      if (link) {
        const current = categoryLink(existing);
        const unchanged =
          current !== undefined &&
          ('holdingId' in link
            ? 'holdingId' in current && current.holdingId === link.holdingId
            : 'assetClassId' in current && current.assetClassId === link.assetClassId);
        const target =
          'holdingId' in link
            ? await getHolding(db, link.holdingId)
            : await getAssetClass(db, link.assetClassId);
        if (!target || (target.archived && !unchanged)) {
          return err([{ field: 'link', code: 'required' }]);
        }
      }

      const updated: BudgetCategory = { ...existing, updatedAt: resolvedDeps.now() };
      delete updated.linkedAssetClassId;
      delete updated.linkedHoldingId;
      if (link && 'holdingId' in link) {
        updated.linkedHoldingId = link.holdingId;
      } else if (link) {
        updated.linkedAssetClassId = link.assetClassId;
      }
      await putBudgetCategory(db, updated);
      return ok(updated);
    },

    async moveBudgetCategory(id, direction) {
      const existing = await getBudgetCategory(db, id);
      if (!existing) {
        throw new NotFoundError(`BudgetCategory "${id}" not found`);
      }

      const siblings = (await listBudgetCategories(db)).filter(
        (category) => category.kind === existing.kind,
      );
      const index = siblings.findIndex((category) => category.id === id);
      const neighborIndex = direction === 'up' ? index - 1 : index + 1;
      if (index < 0 || neighborIndex < 0 || neighborIndex >= siblings.length) {
        return;
      }

      const timestamp = resolvedDeps.now();
      const orders = new Set(siblings.map((category) => category.order));
      const normalized =
        orders.size === siblings.length
          ? siblings
          : siblings.map((category, position) => ({ ...category, order: position }));

      const current = normalized[index]!;
      const neighbor = normalized[neighborIndex]!;
      const swapped = new Map<string, BudgetCategory>([
        [current.id, { ...current, order: neighbor.order, updatedAt: timestamp }],
        [neighbor.id, { ...neighbor, order: current.order, updatedAt: timestamp }],
      ]);
      const changed = normalized
        .map((category) => swapped.get(category.id) ?? category)
        .filter((category, position) => category !== siblings[position]);
      await putBudgetCategories(db, changed);
    },

    async getBudgetSettings() {
      const settings = await getSettings(db);
      if (settings?.budget) {
        return settings.budget;
      }
      // Bez zapisanego roku startowego Budżet sięga do najstarszych danych, żeby nowy rok
      // kalendarzowy ich nie ukrył (D33).
      const defaults = defaultBudgetSettings(resolvedDeps.today());
      const [firstPlanEntry] = await listPlanEntries(db);
      const [firstTransaction] = await listTransactions(db);
      const dataYears = [firstPlanEntry?.month, firstTransaction?.date]
        .filter((value) => value !== undefined)
        .map((value) => Number(value.slice(0, 4)));
      return {
        ...defaults,
        budgetStartYear: Math.min(defaults.budgetStartYear, ...dataYears),
      };
    },

    async updateBudgetSettings(input) {
      const settings = await getSettings(db);
      if (!settings) {
        throw new NotFoundError('AppSettings record not found');
      }

      const validation = validateBudgetSettings(input);
      if (!validation.ok) {
        return validation;
      }

      await putSettings(db, { ...settings, budget: validation.value });
      return ok(validation.value);
    },

    async listPlanEntries({ year }) {
      const yyyy = String(year).padStart(4, '0');
      return listPlanEntries(db, { fromMonth: `${yyyy}-01`, toMonth: `${yyyy}-12` });
    },

    async setPlanAmount(categoryId, month, amountMinor) {
      const validation = validatePlanEntry({
        categoryId,
        month,
        amountMinor,
        currency: BASE_CURRENCY,
      });
      if (!validation.ok) {
        return validation;
      }

      const category = await getBudgetCategory(db, categoryId);
      if (!category || category.archived) {
        return err([{ field: 'categoryId', code: 'required' }]);
      }

      const existing = await getPlanEntry(db, categoryId, month);
      if (amountMinor === 0) {
        if (existing) {
          await deletePlanEntry(db, existing.id);
        }
        return ok(null);
      }

      const timestamp = resolvedDeps.now();
      const record: BudgetPlanEntry = existing
        ? { ...existing, amountMinor, updatedAt: timestamp }
        : {
            id: resolvedDeps.newId(),
            categoryId,
            month,
            amountMinor,
            currency: BASE_CURRENCY,
            createdAt: timestamp,
            updatedAt: timestamp,
          };
      await putPlanEntry(db, record);
      return ok(record);
    },

    async listTransactions(opts) {
      return listTransactions(db, opts);
    },

    async addTransaction(input) {
      const validation = await validateTransactionDraft(db, input);
      if (!validation.ok) {
        return validation;
      }
      const timestamp = resolvedDeps.now();
      const record: Transaction = {
        id: resolvedDeps.newId(),
        ...validation.value,
        currency: BASE_CURRENCY,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      await putTransaction(db, record);
      return ok(record);
    },

    async updateTransaction(id, input) {
      const existing = await getTransaction(db, id);
      if (!existing) {
        throw new NotFoundError(`Transaction "${id}" not found`);
      }
      const validation = await validateTransactionDraft(db, input, existing.categoryId);
      if (!validation.ok) {
        return validation;
      }
      const record: Transaction = {
        id: existing.id,
        ...validation.value,
        currency: existing.currency,
        createdAt: existing.createdAt,
        updatedAt: resolvedDeps.now(),
      };
      if (existing.importBatchId !== undefined) {
        record.importBatchId = existing.importBatchId;
      }
      await putTransaction(db, record);
      return ok(record);
    },

    async deleteTransaction(id) {
      const existing = await getTransaction(db, id);
      if (!existing) {
        throw new NotFoundError(`Transaction "${id}" not found`);
      }
      await deleteTransaction(db, id);
    },

    getBudgetCategoryUsage: (id) => getCategoryUsage(db, id),
    getHoldingUsage: (id) => getHoldingUsage(db, id),
    getAssetClassUsage: (id) => getAssetClassUsage(db, id),
    deleteBudgetCategory: (id) => deleteBudgetCategory(db, id),
    deleteHolding: (id) => deleteHolding(db, id),
    deleteAssetClass: (id) => deleteAssetClass(db, id),

    async exportBackup() {
      const data = await exportAll(db);
      const json = serializeBackup(data, resolvedDeps.now());
      const fileName = backupFileName(resolvedDeps.today());
      return { fileName, json };
    },

    async previewImport(text) {
      const parsed = parseBackup(text);
      if (!parsed.ok) {
        return parsed;
      }
      const currentData = await exportAll(db);
      return ok({
        file: parsed.value,
        incoming: countBackup(parsed.value.data),
        current: countBackup(currentData),
      });
    },

    async importBackup(file) {
      await replaceAll(db, file.data);
    },

    async commitTransactionImport(input) {
      const drafts = input.report.drafts.filter(
        (draft) => !(input.skipDuplicates && draft.duplicateOfExisting),
      );
      if (drafts.length === 0) {
        return err('nothingToImport');
      }

      const all = await listBudgetCategories(db, { includeArchived: true });
      const byId = new Map(all.map((category) => [category.id, category]));
      const suggested = suggestCategoryResolutions(input.report.categoryKeys, all);
      const timestamp = resolvedDeps.now();
      const batchId = resolvedDeps.newId();
      const categoryIdByKey = new Map<string, string>();
      const newCategories: BudgetCategory[] = [];

      for (const draft of drafts) {
        const keyId = categoryKeyId(draft.categoryKey);
        if (categoryIdByKey.has(keyId)) {
          continue;
        }
        const resolution = input.resolutions.get(keyId) ?? suggested.get(keyId);
        if (resolution?.action === 'existing') {
          const category = byId.get(resolution.categoryId);
          if (!category || category.archived || category.kind !== draft.categoryKey.kind) {
            return err('staleCategories');
          }
          categoryIdByKey.set(keyId, category.id);
        } else if (resolution?.action === 'create') {
          const validation = validateBudgetCategory(draft.categoryKey);
          if (!validation.ok) {
            return err('invalidDraft');
          }
          const { kind, name } = validation.value;
          if (isDuplicateCategoryName(name, kind, [...all, ...newCategories])) {
            return err('staleCategories');
          }
          const record: BudgetCategory = {
            id: resolvedDeps.newId(),
            kind,
            name,
            order: nextOrder(
              [...all, ...newCategories].filter((category) => category.kind === kind),
            ),
            archived: false,
            importBatchId: batchId,
            createdAt: timestamp,
            updatedAt: timestamp,
          };
          newCategories.push(record);
          categoryIdByKey.set(keyId, record.id);
        } else {
          return err('staleCategories');
        }
      }

      const transactions: Transaction[] = [];
      for (const draft of drafts) {
        const categoryId = categoryIdByKey.get(categoryKeyId(draft.categoryKey))!;
        const fields: TransactionDraft = {
          date: draft.date,
          kind: draft.kind,
          categoryId,
          amountMinor: draft.amountMinor,
        };
        if (draft.details !== undefined) {
          fields.details = draft.details;
        }
        const validation = validateTransaction(
          { ...fields, currency: BASE_CURRENCY },
          { kind: draft.categoryKey.kind },
        );
        if (!validation.ok) {
          return err('invalidDraft');
        }
        transactions.push({
          id: resolvedDeps.newId(),
          ...validation.value,
          currency: BASE_CURRENCY,
          importBatchId: batchId,
          createdAt: timestamp,
          updatedAt: timestamp,
        });
      }

      const batch: ImportBatch = {
        id: batchId,
        source: input.source,
        fileName: input.fileName,
        importedAt: timestamp,
        counts: { transactions: transactions.length, categories: newCategories.length },
        backupRef: input.backupRef,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      await commitImportBatch(db, { batch, categories: newCategories, transactions });
      return ok(batch);
    },

    async undoImportBatch(batchId) {
      const result = await deleteImportBatch(db, batchId);
      return result === null ? err('notFound') : ok(result);
    },

    async listImportBatches() {
      return listImportBatches(db);
    },

    async commitPlanImport({ year, categories }) {
      const all = await listBudgetCategories(db, { includeArchived: true });
      const suggested = suggestCategoryResolutions(categories, all);
      const timestamp = resolvedDeps.now();
      const newCategories: BudgetCategory[] = [];
      const entries: BudgetPlanEntry[] = [];

      for (const category of categories) {
        const resolution = suggested.get(categoryKeyId(category));
        let categoryId: string;
        if (resolution?.action === 'existing') {
          categoryId = resolution.categoryId;
        } else {
          const validation = validateBudgetCategory(category);
          if (!validation.ok) {
            return err('invalidDraft');
          }
          const { kind, name } = validation.value;
          categoryId = resolvedDeps.newId();
          newCategories.push({
            id: categoryId,
            kind,
            name,
            order: nextOrder([...all, ...newCategories].filter((item) => item.kind === kind)),
            archived: false,
            createdAt: timestamp,
            updatedAt: timestamp,
          });
        }

        for (const [month, amountMinor] of category.amounts) {
          if (Number(month.slice(0, 4)) !== year) {
            continue;
          }
          const validation = validatePlanEntry({
            categoryId,
            month,
            amountMinor,
            currency: BASE_CURRENCY,
          });
          if (!validation.ok || amountMinor === 0) {
            return err('invalidDraft');
          }
          entries.push({
            id: resolvedDeps.newId(),
            categoryId,
            month,
            amountMinor,
            currency: BASE_CURRENCY,
            createdAt: timestamp,
            updatedAt: timestamp,
          });
        }
      }

      if (entries.length === 0 && newCategories.length === 0) {
        return err('nothingToImport');
      }
      await commitPlanEntries(db, { categories: newCategories, entries });
      return ok({ entries: entries.length, categories: newCategories.length });
    },

    async commitPlanProposal({ year, amounts }) {
      if (amounts.length === 0) {
        return err('nothingToSave');
      }
      const timestamp = resolvedDeps.now();
      const entries: BudgetPlanEntry[] = [];
      for (const { categoryId, month, amountMinor } of amounts) {
        const validation = validatePlanEntry({
          categoryId,
          month,
          amountMinor,
          currency: BASE_CURRENCY,
        });
        if (!validation.ok || amountMinor === 0 || Number(month.slice(0, 4)) !== year) {
          return err('invalidDraft');
        }
        entries.push({
          id: resolvedDeps.newId(),
          categoryId,
          month,
          amountMinor,
          currency: BASE_CURRENCY,
          createdAt: timestamp,
          updatedAt: timestamp,
        });
      }
      await commitPlanEntries(db, { categories: [], entries });
      return ok({ entries: entries.length });
    },
  };
}
