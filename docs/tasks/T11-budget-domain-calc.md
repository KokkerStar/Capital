# T11 — Domena budżetu: plan, wykonanie, stopa oszczędności, okresy, top 5

## Status

`proposed` · czeka na akceptację Człowieka (razem z decyzją D15 w [`PLAN.md`](../../PLAN.md) §8) · bez osobnego planu (tylko warstwa `domain/`)

## Cel

Komplet czystych obliczeń budżetu, z których skorzystają ekrany planu (T14) i pulpitu budżetu (T17). Zakres to reguły 1–3 i 6–10 z `PLAN.md` §5: sumy planu, „do rozdysponowania”, okresy, wykonanie vs budżet, saldo okresu, stopa oszczędności i dane do wykresów top 5. Wartości w testach są policzone ręcznie.

## Kontekst

- [`PLAN.md`](../../PLAN.md): §5 reguły 1–3, 6–10 (reguła 4 „agregacje okresów używają daty efektywnej”), §8 D14, **D15 (proponowana w tym PR)**.
- Na `main` (T10): `src/domain/budget/` (`BudgetCategory`, `BudgetPlanEntry`, `Transaction`, `BudgetSettings`, `effectiveDate`), `src/domain/shared/months.ts` (`IsoMonth`, `addMonths`, `daysInMonth`, `monthOf`, `firstDayOf`), `sumMinor`, `compareIsoDate`.
- Uwaga z review T10: `months.ts` i `dates.ts` mają osobne kopie `DAYS_IN_MONTH`. Przy okazji tego zadania zostaje jedna, w `dates.ts`.
- Poza zakresem: storage v2 (T12), UI (T13+), powiązanie z kapitałem (reguła 11, T16).

## Kontrakty

Wszystko przez `src/domain/index.ts`. Kwoty w groszach, sumy przez `sumMinor`. `MonthArray` = krotka 12 liczb (indeks 0 = styczeń).

### `src/domain/budget/period.ts` (reguła 9)

```ts
export type BudgetPeriod = { kind: 'month'; month: IsoMonth } | { kind: 'year'; year: number };
export function periodRange(period: BudgetPeriod): { start: IsoDate; end: IsoDate }; // włącznie
export function isInPeriod(date: IsoDate, period: BudgetPeriod): boolean;
export function periodDays(period: BudgetPeriod, today: IsoDate): { total: number; elapsed: number };
// elapsed: okres miniony = total; przyszły = 0; bieżący = dni od start do today włącznie
export function periodMonths(period: BudgetPeriod): IsoMonth[]; // miesiąc → [m]; rok → 12 miesięcy
```

### `src/domain/budget/plan.ts` (reguły 1–3)

```ts
export type MonthArray = readonly [number, number, number, number, number, number, number, number, number, number, number, number];
export interface PlanTotals { months: MonthArray; total: number }

export function planRowTotals(entries: readonly BudgetPlanEntry[], categoryId: string, year: number): PlanTotals;         // reguła 1
export function planSectionTotals(entries: readonly BudgetPlanEntry[], categories: readonly BudgetCategory[], kind: BudgetKind, year: number): PlanTotals; // reguła 2
export function toBeAllocated(entries: readonly BudgetPlanEntry[], categories: readonly BudgetCategory[], year: number): PlanTotals; // reguła 3: income − (expense + savings)
export function planAmount(entries: readonly BudgetPlanEntry[], categoryId: string, period: BudgetPeriod): number;        // budżet kategorii w okresie
```

- Kilka wpisów dla tej samej pary (kategoria, miesiąc) jest sumowanych (unikalność zapewni storage w T12).
- Wpisy kategorii nieistniejącej w `categories` są pomijane w sumach sekcji. Zarchiwizowane kategorie liczą się, jeśli mają wpisy (D15).

### `src/domain/budget/performance.ts` (reguły 6–8)

```ts
export interface CategoryPerformance {
  categoryId: string;
  kind: BudgetKind;
  order: number;
  trackedMinor: number;
  budgetMinor: number;
  complBp: number | null;    // tracked / budget w pb (D15); null gdy budget = 0
  remainingMinor: number;    // max(budget − tracked, 0)
  excessMinor: number;       // max(tracked − budget, 0)
}

export interface PeriodTotals { incomeMinor: number; expenseMinor: number; savingsMinor: number; balanceMinor: number } // balance = income − (expense + savings)

export function periodTotals(transactions: readonly Transaction[], period: BudgetPeriod, shift: BudgetSettings['lateIncomeShift']): PeriodTotals; // reguła 7
export function categoryPerformance(input: {
  categories: readonly BudgetCategory[];
  planEntries: readonly BudgetPlanEntry[];
  transactions: readonly Transaction[];
  period: BudgetPeriod;
  shift: BudgetSettings['lateIncomeShift'];
}): CategoryPerformance[]; // reguła 6
export function savingsRateBp(totals: PeriodTotals, mode: SavingsRateMode): number | null; // reguła 8
export function ratioBp(numerator: number, denominator: number): number | null; // wspólne zaokrąglenie D15
```

- Transakcja należy do okresu według `effectiveDate(tx, shift)` (reguła 4).
- `categoryPerformance`: wszystkie aktywne kategorie plus zarchiwizowane z `trackedMinor ≠ 0` lub `budgetMinor ≠ 0` (D15). Kolejność: `income`, `expense`, `savings`, w każdej po `order`, potem `id`.
- `ratioBp`: `round(numerator × 10000 / denominator)`, połówki od zera, liczone na liczbach całkowitych (np. `BigInt`) bez floatów; `denominator = 0` → `null`.
- `savingsRateBp`: `allocated` = `ratioBp(savings, income)`; `notSpent` = `ratioBp(income − expense, income)`.

### `src/domain/budget/charts.ts` (reguła 10)

```ts
export type ChartSlice = { categoryId: string; amountMinor: number } | { categoryId: 'other'; amountMinor: number };
export function topCategories(rows: readonly CategoryPerformance[], kind: BudgetKind, opts?: { limit?: number; by?: 'tracked' | 'budget' }): ChartSlice[];
// domyślnie limit 5, by 'tracked'; pomija 0; malejąco, remis po order; reszta > 0 → jeden wycinek 'other'
export function sortByPerformance(rows: readonly CategoryPerformance[]): CategoryPerformance[];
// tracked ↓, potem budget ↓, potem order ↑; nie mutuje wejścia
```

## Pliki

```
src/domain/shared/dates.ts  src/domain/shared/months.ts           (jedna tablica DAYS_IN_MONTH)
src/domain/budget/period.ts        + period.test.ts
src/domain/budget/plan.ts          + plan.test.ts
src/domain/budget/performance.ts   + performance.test.ts
src/domain/budget/charts.ts        + charts.test.ts
src/domain/budget/test-fixtures.ts                                (syntetyczne dane z tabeli niżej)
src/domain/index.ts
```

## Ograniczenia

- Tylko `src/domain/`. Bez nowych zależności, bez `Date`/`Intl`/floatów w obliczeniach (`grep` w kryteriach).
- Nazwy w fixture syntetyczne (np. „Wpływ A”, „Wydatek B”), nigdy z `Budget Plan.xlsx`.
- Funkcje nie mutują wejścia.

## Kryteria akceptacji

1. `npm ci && npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → kod 0; `ci.yml` zielone na SHA z pakietu.
2. Testy z tabel niżej istnieją i są zielone; istniejące testy bez zmian.
3. `grep -rnE "new Date|Date\.now|Intl\.|parseFloat|toFixed|Math\.round" src/domain/budget` → brak wyników.

### Fixture (`test-fixtures.ts`)

Kategorie: `I1` income (order 0); `E1` expense (0); `E2` expense (1); `E3` expense (2, **zarchiwizowana**); `S1` savings (0). Przesunięcie: włączone od dnia 25.

Plan 2026: `I1` sty 500000, lut 500000 · `E1` sty 200000, lut 250000 · `E2` sty 100000 · `S1` sty 100000, lut 100000.

Transakcje: `I1` 2025-12-27 500000 (efektywnie 2026-01-01) · `I1` 2026-01-26 520000 (efektywnie 2026-02-01) · `E1` 2026-01-10 150000 · `E1` 2026-01-20 80000 · `E2` 2026-01-15 100000 · `E3` 2026-01-05 10000 · `S1` 2026-01-31 120000.

| Plik testu | Przypadek | Oczekiwane |
| ---------- | --------- | ---------- |
| `plan.test.ts` | `planRowTotals(I1, 2026)` | `months[0] = months[1] = 500000`, reszta 0, `total` 1000000 |
|  | `planSectionTotals(expense, 2026)` | sty 300000, lut 250000, `total` 550000 |
|  | `toBeAllocated(2026)` | sty 100000, lut 150000, pozostałe 0, `total` 250000 |
|  | dwa wpisy `E1` 2026-01 (200000 + 5000) | `planRowTotals` sty 205000 |
|  | wpis kategorii spoza `categories` | pominięty w `planSectionTotals` |
|  | `planAmount(E1, rok 2026)` / `(E1, 2026-02)` | 450000 / 250000 |
| `period.test.ts` | `periodRange` dla 2026-02 / roku 2028 | `2026-02-01…2026-02-28` / `2028-01-01…2028-12-31` |
|  | `periodDays(2026-02, today)` dla `2026-02-10`, `2026-01-15`, `2026-03-01` | `{28, 10}`, `{28, 0}`, `{28, 28}` |
|  | `periodDays(rok 2028, '2028-03-01')` | `{366, 61}` |
|  | `isInPeriod('2026-12-31', rok 2026)`, `('2027-01-01', rok 2026)` | `true`, `false` |
| `performance.test.ts` | `periodTotals(2026-01)` | income 500000, expense 340000, savings 120000, balance 40000 |
|  | `periodTotals(rok 2026)` | income 1020000 (oba wpływy po przesunięciu) |
|  | `periodTotals(2026-01)` z przesunięciem wyłączonym | income 520000 |
|  | `categoryPerformance(2026-01)` → `E1` | tracked 230000, budget 200000, `complBp` 11500, remaining 0, excess 30000 |
|  | → `E2` / `I1` / `S1` | `complBp` 10000 / 10000 / 12000; `S1` excess 20000 |
|  | → `E3` (zarchiwizowana, tracked 10000, budget 0) | obecna; `complBp` `null`, excess 10000 |
|  | `categoryPerformance(2026-03)` | `E3` nieobecna; aktywne z zerami i `complBp` `null` |
|  | kolejność wyniku | `I1, E1, E2, E3, S1` |
|  | `savingsRateBp(totals 2026-01, 'allocated')` / `'notSpent'` | 2400 / 3200 |
|  | income 0 | `null` dla obu trybów |
|  | income 100000, expense 150000, `notSpent` | −5000 |
|  | `ratioBp(1, 3)`, `(2, 3)`, `(1, 8)`, `(1, 20000)`, `(-1, 20000)`, `(5, 0)` | 3333, 6667, 1250, 1, −1, `null` |
| `charts.test.ts` | 7 kategorii expense z tracked 50, 40, 30, 20, 10, 5, 0 | 5 wycinków (50…10) + `other` 5; brak zera |
|  | 4 niezerowe kategorie | 4 wycinki, bez `other` |
|  | remis tracked 30/30 | wyższy `order` dalej |
|  | `by: 'budget'` | wycinki wg `budgetMinor` |
|  | `sortByPerformance` (tracked równe, różny budget) | wyższy budget pierwszy; wejście bez zmian |

## Review Focus

- Data efektywna w agregacjach okresów (wpływ z 27.12 liczy się w styczniu, z 26.01 w lutym).
- Zaokrąglenie D15 na liczbach całkowitych, połówki od zera, także dla wartości ujemnych.
- Zarchiwizowane kategorie: obecne tylko z planem lub wykonaniem.
- Dni okresu dla lat przestępnych i granic okresów.
