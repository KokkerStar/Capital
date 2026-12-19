import {
  BASE_CURRENCY,
  err,
  ok,
  validateAssetClass,
  validateHolding,
  type AssetClass,
  type AssetClassInput,
  type Holding,
  type HoldingInput,
  type Result,
  type ValidationIssue,
} from '../domain';
import {
  getAssetClass,
  getHolding,
  listAssetClasses,
  listHoldings,
  putAssetClass,
  putHolding,
  type CapitalDatabase,
} from '../storage';

export interface AppDeps {
  now: () => string;
  newId: () => string;
}

export type CommandResult<T> = Result<T, ValidationIssue[]>;

export interface CapitalService {
  listAssetClasses(opts?: { includeArchived?: boolean }): Promise<AssetClass[]>;
  createAssetClass(input: AssetClassInput): Promise<CommandResult<AssetClass>>;
  updateAssetClass(id: string, input: AssetClassInput): Promise<CommandResult<AssetClass>>;
  setAssetClassArchived(id: string, archived: boolean): Promise<AssetClass>;

  listHoldings(opts?: { assetClassId?: string; includeArchived?: boolean }): Promise<Holding[]>;
  createHolding(input: Omit<HoldingInput, 'currency'>): Promise<CommandResult<Holding>>;
  updateHolding(id: string, input: Omit<HoldingInput, 'currency'>): Promise<CommandResult<Holding>>;
  setHoldingArchived(id: string, archived: boolean): Promise<Holding>;
}

export class NotFoundError extends Error {
  constructor(message = 'Record not found') {
    super(message);
    this.name = 'NotFoundError';
  }
}

const DEFAULT_DEPS: AppDeps = {
  now: () => new Date().toISOString(),
  newId: () => crypto.randomUUID(),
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

export function resolveAppDeps(deps?: Partial<AppDeps>): AppDeps {
  return {
    now: deps?.now ?? DEFAULT_DEPS.now,
    newId: deps?.newId ?? DEFAULT_DEPS.newId,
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
  };
}
