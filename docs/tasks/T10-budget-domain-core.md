# T10 — Domena budżetu: typy, miesiące, data efektywna, saldo narastające

## Status

`proposed` · czeka na akceptację Człowieka (razem z decyzją D14 w [`PLAN.md`](../../PLAN.md) §8) · bez osobnego planu (tylko warstwa `domain/`)

## Cel

Pierwszy klocek Etapu 2: czysta warstwa `src/domain/budget/` z typami budżetu, walidacją danych z formularzy, pomocnikami miesięcy oraz regułami 4 (data efektywna) i 5 (saldo narastające) z `PLAN.md` §5. Bez storage i UI. Kolejne zadania (T11 obliczenia planu i wykonania, T12 storage v2) budują na tych kontraktach.

## Kontekst

- [`PLAN.md`](../../PLAN.md): §4 „Etap 2 (schemat v2)”, §5 reguły 4 i 5, §8 D0b, D1, D7, **D14 (proponowana w tym PR)**.
- [`AGENTS.md`](../../AGENTS.md): domena bez Reacta, IndexedDB i `Date.now()`; kwoty w groszach.
- Na `main`: `src/domain/shared/` (`Result`, `isIsoDate`, `compareIsoDate`, `isAmountMinor`, `BASE_CURRENCY`, `CurrencyCode`), wzorzec walidacji z `src/domain/capital/validation.ts` (`ValidationIssue`, limity długości nazw).
- `Budget Plan.xlsx` to tylko referencja struktury. Nazwy kategorii z arkusza nie trafiają do kodu ani testów; testy używają nazw syntetycznych („Wpływ A”, „Wydatek B”).
- Poza zakresem: reguły 1–3 i 6–10 (T11), storage i migracja v1→v2 (T12), UI (T13+), powiązanie z kapitałem (T16).

## Kontrakty

Wszystkie eksporty publiczne przez `src/domain/index.ts`.

### `src/domain/shared/months.ts` (nowy)

```ts
export type IsoMonth = string; // 'YYYY-MM'
export function isIsoMonth(value: string): boolean;                  // '2026-12' ok; '2026-13', '2026-1', '26-01' nie
export function monthOf(date: IsoDate): IsoMonth;                    // '2026-12-31' → '2026-12'
export function addMonths(month: IsoMonth, delta: number): IsoMonth; // ('2026-12', 1) → '2027-01'; ('2026-01', -1) → '2025-12'
export function daysInMonth(month: IsoMonth): number;                // '2028-02' → 29
export function firstDayOf(month: IsoMonth): IsoDate;                // '2027-01' → '2027-01-01'
```

`isLeapYear` z `dates.ts` staje się eksportem współdzielonym (bez zmiany zachowania).

### `src/domain/budget/types.ts`

```ts
export type BudgetKind = 'income' | 'expense' | 'savings';
export type SavingsRateMode = 'allocated' | 'notSpent';

export interface BudgetSettings {
  budgetStartYear: number;                                // liczba całkowita 2000–2100
  lateIncomeShift: { enabled: boolean; fromDay: number }; // fromDay 1–31 (D14)
  savingsRateMode: SavingsRateMode;
}

export interface BudgetCategory extends RecordMeta {      // RecordMeta jak w capital/types.ts (wydziel do shared, jeśli trzeba)
  kind: BudgetKind;
  name: string;
  order: number;
  archived: boolean;
  linkedAssetClassId?: string; // T16
  linkedHoldingId?: string;    // T16
}

export interface BudgetPlanEntry extends RecordMeta {
  categoryId: string;
  month: IsoMonth;
  amountMinor: number; // ≥ 0
  currency: CurrencyCode;
}

export interface Transaction extends RecordMeta {
  date: IsoDate;
  kind: BudgetKind;
  categoryId: string;
  amountMinor: number; // > 0
  currency: CurrencyCode;
  details?: string;
}
```

### `src/domain/budget/defaults.ts`

```ts
export function defaultBudgetSettings(today: IsoDate): BudgetSettings;
// { budgetStartYear: rok z today, lateIncomeShift: { enabled: false, fromDay: 25 }, savingsRateMode: 'allocated' }
```

### `src/domain/budget/validation.ts`

```ts
export type BudgetValidationCode = ValidationCode | 'kindMismatch' | 'mustBePositive' | 'outOfRange';
export interface BudgetValidationIssue { field: string; code: BudgetValidationCode }

export type BudgetCategoryInput = Pick<BudgetCategory, 'kind' | 'name'>;
export type TransactionInput = Pick<Transaction, 'date' | 'kind' | 'categoryId' | 'amountMinor' | 'currency' | 'details'>;
export type PlanEntryInput = Pick<BudgetPlanEntry, 'categoryId' | 'month' | 'amountMinor' | 'currency'>;

export function validateBudgetCategory(input: BudgetCategoryInput): Result<BudgetCategoryInput, BudgetValidationIssue[]>;
export function validateTransaction(input: TransactionInput, category: Pick<BudgetCategory, 'kind'> | undefined): Result<TransactionInput, BudgetValidationIssue[]>;
export function validatePlanEntry(input: PlanEntryInput): Result<PlanEntryInput, BudgetValidationIssue[]>;
export function validateBudgetSettings(input: BudgetSettings): Result<BudgetSettings, BudgetValidationIssue[]>;
```

Reguły (każda zwraca wszystkie problemy naraz, `field` = nazwa pola):
- Nazwa kategorii: `trim`, 1–60 znaków (`required`, `tooLong`); `kind` z listy (`required`).
- Transakcja: `isIsoDate(date)` (`invalidDate`); `amountMinor` bezpieczna liczba całkowita `> 0` (`invalidAmount` / `mustBePositive`); `currency === BASE_CURRENCY` (`invalidCurrency`); `categoryId` niepusty i `category` istnieje (`required`); `category.kind === kind` (`kindMismatch`); `details` po `trim` ≤ 500 (`tooLong`), pusty → pominięty. Data z przyszłości jest dozwolona (planowane wpływy).
- Wpis planu: `isIsoMonth(month)` (`invalidDate`); `amountMinor` bezpieczna liczba całkowita `≥ 0` (`invalidAmount`); waluta jak wyżej.
- Ustawienia: `budgetStartYear` 2000–2100, `fromDay` 1–31 (`outOfRange`).

### `src/domain/budget/ledger.ts` (reguły 4 i 5)

```ts
// Reguła 4. Tylko kind = 'income' przy włączonym przesunięciu i dniu ≥ fromDay → 1. dzień następnego miesiąca.
export function effectiveDate(tx: Pick<Transaction, 'date' | 'kind'>, shift: BudgetSettings['lateIncomeShift']): IsoDate;

export interface LedgerRow {
  transaction: Transaction;
  effectiveDate: IsoDate;
  signedMinor: number;  // income: +amount; expense i savings: −amount
  balanceMinor: number; // saldo narastające po tej transakcji (reguła 5)
}

// Reguła 5. Kolejność: date ↑, createdAt ↑, id ↑ (D14). Nie mutuje wejścia.
export function buildLedger(transactions: readonly Transaction[], shift: BudgetSettings['lateIncomeShift']): LedgerRow[];

// Saldo na koniec dnia `date` (po dacie transakcji, nie efektywnej); 0, gdy brak transakcji.
export function balanceAt(transactions: readonly Transaction[], date: IsoDate): number;
```

- Sumy przez `sumMinor` (bez floatów). Rezultat poza `Number.MAX_SAFE_INTEGER` → `RangeError` (jak `sumMinor`).
- Waluta transakcji inna niż waluta pierwszej → `RangeError` (jak `buildPortfolioSnapshot`).

## Pliki

```
src/domain/shared/months.ts       + months.test.ts
src/domain/shared/dates.ts                                (eksport isLeapYear)
src/domain/shared/record.ts                               (RecordMeta wydzielone z capital/types.ts, jeśli Budowniczy wybierze wspólny typ)
src/domain/capital/types.ts                               (tylko import RecordMeta, bez zmiany kształtu)
src/domain/budget/types.ts
src/domain/budget/defaults.ts     + defaults.test.ts
src/domain/budget/validation.ts   + validation.test.ts
src/domain/budget/ledger.ts       + ledger.test.ts
src/domain/index.ts
```

## Ograniczenia

- Tylko `src/domain/`. Bez nowych zależności.
- Bez `Date`, `Date.now()` i `Intl` w `budget/` i `months.ts`: obliczenia na liczbach z tekstu `YYYY-MM(-DD)`.
- Bez nazw kategorii z `Budget Plan.xlsx` w kodzie i testach.
- TDD: najpierw testy z tabeli niżej.

## Kryteria akceptacji

1. `npm ci && npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → kod 0; `ci.yml` zielone na SHA z pakietu.
2. Testy z tabeli niżej istnieją i są zielone; istniejące testy bez zmian.
3. `grep -rnE "new Date|Date\.now|Intl\." src/domain/budget src/domain/shared/months.ts` → brak wyników.

| Plik testu | Przypadek | Oczekiwane |
| ---------- | --------- | ---------- |
| `months.test.ts` | `isIsoMonth` dla `'2026-12'`, `'2026-13'`, `'2026-00'`, `'2026-1'`, `'abcd-ef'` | `true`, potem 4× `false` |
|  | `addMonths('2026-12', 1)`, `('2026-01', -1)`, `('2026-05', 24)`, `('2026-05', 0)` | `'2027-01'`, `'2025-12'`, `'2028-05'`, `'2026-05'` |
|  | `daysInMonth` dla `'2028-02'`, `'2026-02'`, `'1900-02'`, `'2000-02'`, `'2026-04'` | 29, 28, 28, 29, 30 |
|  | `monthOf('2026-12-31')`, `firstDayOf('2027-01')` | `'2026-12'`, `'2027-01-01'` |
| `defaults.test.ts` | `defaultBudgetSettings('2026-12-23')` | rok 2026, przesunięcie wyłączone, `fromDay` 25, `allocated` |
| `validation.test.ts` | kategoria `'  '` / 61 znaków / poprawna z `trim` | `required` / `tooLong` / `ok` z przyciętą nazwą |
|  | transakcja `amountMinor: 0`, `-5`, `12.5` | `mustBePositive`, `mustBePositive`, `invalidAmount` |
|  | transakcja `kind: 'income'` w kategorii `expense` | `kindMismatch` |
|  | transakcja z `category` `undefined` | `{ field: 'categoryId', code: 'required' }` |
|  | transakcja z datą `'2026-02-30'` i walutą `'EUR'` naraz | dwa problemy: `invalidDate`, `invalidCurrency` |
|  | transakcja z datą w przyszłości | `ok` |
|  | `details: '   '` | `ok`, `details` pominięte |
|  | wpis planu `amountMinor: 0` / `-1` / miesiąc `'2026-13'` | `ok` / `invalidAmount` / `invalidDate` |
|  | ustawienia `fromDay: 0`, `32`, rok `1999` | `outOfRange` dla każdego |
| `ledger.test.ts` | `effectiveDate` income 2026-03-25, przesunięcie on od 25 | `'2026-04-01'` |
|  | income 2026-03-24, on od 25 | `'2026-03-24'` |
|  | income 2026-12-28, on od 25 | `'2027-01-01'` |
|  | expense 2026-03-28, on od 25 | `'2026-03-28'` |
|  | income 2026-03-28, przesunięcie off | `'2026-03-28'` |
|  | income 2026-02-28, on od 31 (luty krótszy) | `'2026-02-28'` (D14) |
|  | `buildLedger`: income 1000,00 (01.03), expense 200,00 (02.03), savings 300,00 (02.03) | salda 100000, 80000, 50000; `signedMinor` +100000, −20000, −30000 |
|  | dwie transakcje tego samego dnia z różnym `createdAt` w odwrotnej kolejności wejścia | wiersze posortowane po `createdAt`; przy równym `createdAt` po `id` |
|  | wejście zamrożone (`Object.freeze`) | brak wyjątku, wejście bez zmian |
|  | pusta lista | `[]` |
|  | `balanceAt(..., '2026-03-01')` dla danych wyżej; `'2026-02-28'`; `'2026-12-31'` | 100000; 0; 50000 |
|  | income 2026-03-28 z przesunięciem: saldo liczone po dacie | `balanceAt(..., '2026-03-28')` zawiera tę kwotę, `effectiveDate` `'2026-04-01'` |
|  | waluty `PLN` i `EUR` w jednej liście | `RangeError` |

## Review Focus

- Data efektywna wpływa tylko na `effectiveDate`, a saldo liczy się po `date` (reguła 5).
- Przejścia miesięcy i lat bez `Date` (grudzień → styczeń, luty w latach przestępnych).
- Determinizm kolejności przy remisach (D14).
- Brak nazw z arkusza w repo.
