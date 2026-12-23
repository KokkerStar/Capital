import type { BudgetCategory, BudgetPlanEntry, BudgetSettings, Transaction } from './types';

const META = {
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
} as const;

export const FIXTURE_SHIFT_ON: BudgetSettings['lateIncomeShift'] = {
  enabled: true,
  fromDay: 25,
};

export const FIXTURE_SHIFT_OFF: BudgetSettings['lateIncomeShift'] = {
  enabled: false,
  fromDay: 25,
};

export const FIXTURE_CATEGORIES: readonly BudgetCategory[] = [
  { id: 'I1', kind: 'income', name: 'Wpływ A', order: 0, archived: false, ...META },
  { id: 'E1', kind: 'expense', name: 'Wydatek A', order: 0, archived: false, ...META },
  { id: 'E2', kind: 'expense', name: 'Wydatek B', order: 1, archived: false, ...META },
  { id: 'E3', kind: 'expense', name: 'Wydatek C', order: 2, archived: true, ...META },
  { id: 'S1', kind: 'savings', name: 'Oszczędność A', order: 0, archived: false, ...META },
];

export const FIXTURE_PLAN_ENTRIES: readonly BudgetPlanEntry[] = [
  {
    id: 'p-i1-01',
    categoryId: 'I1',
    month: '2026-01',
    amountMinor: 500000,
    currency: 'PLN',
    ...META,
  },
  {
    id: 'p-i1-02',
    categoryId: 'I1',
    month: '2026-02',
    amountMinor: 500000,
    currency: 'PLN',
    ...META,
  },
  {
    id: 'p-e1-01',
    categoryId: 'E1',
    month: '2026-01',
    amountMinor: 200000,
    currency: 'PLN',
    ...META,
  },
  {
    id: 'p-e1-02',
    categoryId: 'E1',
    month: '2026-02',
    amountMinor: 250000,
    currency: 'PLN',
    ...META,
  },
  {
    id: 'p-e2-01',
    categoryId: 'E2',
    month: '2026-01',
    amountMinor: 100000,
    currency: 'PLN',
    ...META,
  },
  {
    id: 'p-s1-01',
    categoryId: 'S1',
    month: '2026-01',
    amountMinor: 100000,
    currency: 'PLN',
    ...META,
  },
  {
    id: 'p-s1-02',
    categoryId: 'S1',
    month: '2026-02',
    amountMinor: 100000,
    currency: 'PLN',
    ...META,
  },
];

export const FIXTURE_TRANSACTIONS: readonly Transaction[] = [
  {
    id: 'tx-i1-dec',
    date: '2025-12-27',
    kind: 'income',
    categoryId: 'I1',
    amountMinor: 500000,
    currency: 'PLN',
    ...META,
  },
  {
    id: 'tx-i1-jan',
    date: '2026-01-26',
    kind: 'income',
    categoryId: 'I1',
    amountMinor: 520000,
    currency: 'PLN',
    ...META,
  },
  {
    id: 'tx-e1-1',
    date: '2026-01-10',
    kind: 'expense',
    categoryId: 'E1',
    amountMinor: 150000,
    currency: 'PLN',
    ...META,
  },
  {
    id: 'tx-e1-2',
    date: '2026-01-20',
    kind: 'expense',
    categoryId: 'E1',
    amountMinor: 80000,
    currency: 'PLN',
    ...META,
  },
  {
    id: 'tx-e2-1',
    date: '2026-01-15',
    kind: 'expense',
    categoryId: 'E2',
    amountMinor: 100000,
    currency: 'PLN',
    ...META,
  },
  {
    id: 'tx-e3-1',
    date: '2026-01-05',
    kind: 'expense',
    categoryId: 'E3',
    amountMinor: 10000,
    currency: 'PLN',
    ...META,
  },
  {
    id: 'tx-s1-1',
    date: '2026-01-31',
    kind: 'savings',
    categoryId: 'S1',
    amountMinor: 120000,
    currency: 'PLN',
    ...META,
  },
];
