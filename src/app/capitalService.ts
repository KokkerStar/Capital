import {
  BASE_CURRENCY,
  backupFileName,
  compareIsoDate,
  countBackup,
  err,
  isIsoDate,
  ok,
  parseBackup,
  serializeBackup,
  validateAssetClass,
  validateHolding,
  validateValuation,
  type AppSettings,
  type AssetClass,
  type AssetClassInput,
  type BackupFile,
  type BackupIssue,
  type Holding,
  type HoldingInput,
  type IsoDate,
  type Result,
  type ValidationIssue,
  type Valuation,
  type ValuationInput,
} from '../domain';
import {
  deleteValuation,
  exportAll,
  getAssetClass,
  getHolding,
  getSettings,
  listAssetClasses,
  listHoldings,
  listValuations,
  putAssetClass,
  putHolding,
  putValuation,
  replaceAll,
  type CapitalDatabase,
} from '../storage';

export interface AppDeps {
  now: () => string;
  newId: () => string;
  today: () => IsoDate;
}

export type ValuationDraft = { date: IsoDate; amountMinor: number };

export type CommandResult<T> = Result<T, ValidationIssue[]>;

export interface ImportPreview {
  file: BackupFile;
  incoming: { assetClasses: number; holdings: number; valuations: number };
  current: { assetClasses: number; holdings: number; valuations: number };
}

export interface CapitalService {
  listAssetClasses(opts?: { includeArchived?: boolean }): Promise<AssetClass[]>;
  createAssetClass(input: AssetClassInput): Promise<CommandResult<AssetClass>>;
  updateAssetClass(id: string, input: AssetClassInput): Promise<CommandResult<AssetClass>>;
  setAssetClassArchived(id: string, archived: boolean): Promise<AssetClass>;

  listHoldings(opts?: { assetClassId?: string; includeArchived?: boolean }): Promise<Holding[]>;
  createHolding(input: Omit<HoldingInput, 'currency'>): Promise<CommandResult<Holding>>;
  updateHolding(id: string, input: Omit<HoldingInput, 'currency'>): Promise<CommandResult<Holding>>;
  setHoldingArchived(id: string, archived: boolean): Promise<Holding>;

  listValuations(opts?: { holdingId?: string }): Promise<Valuation[]>;
  addValuation(holdingId: string, input: ValuationDraft): Promise<CommandResult<Valuation>>;
  updateValuation(id: string, input: ValuationDraft): Promise<CommandResult<Valuation>>;
  deleteValuation(id: string): Promise<void>;

  getSettings(): Promise<AppSettings>;

  exportBackup(): Promise<{ fileName: string; json: string }>;
  previewImport(text: string): Promise<Result<ImportPreview, BackupIssue[]>>;
  importBackup(file: BackupFile): Promise<void>;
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

    async createHolding(input) {
      const validation = await validateHoldingWithActiveClass(db, input);
      if (!validation.ok) {
        return validation;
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
      await putHolding(db, record);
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
  };
}
