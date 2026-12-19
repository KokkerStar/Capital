# T03 — Domena kapitału: Money, klasy, pozycje, wyceny, agregacje

## Status

`approved` · zaakceptowane przez Człowieka 2026-12-19 · bez osobnego planu: przypadki testowe są w tej specyfikacji, kolejność wynika z zależności plików (shared → capital).

## Cel

Czysta warstwa `src/domain/` z typami Etapu 1 i obliczeniami, z których korzysta pulpit kapitału: suma netto, udziały % (zawsze 100,00%), data ostatniej wyceny, walidacja danych z formularzy i parsowanie kwot wpisywanych po polsku.

## Kontekst

- [`PLAN.md`](../../PLAN.md): §4 „Model danych → Etap 1”, §6 „Przypadki brzegowe”, §8 D0b, D1, D2, D3, D6, D9.
- [`AGENTS.md`](../../AGENTS.md): „Architektura i granice warstw” (domena bez Reacta, IndexedDB i `Date.now()`).
- Na `main`: `src/domain/index.ts` (pusty eksport), projekt Vitest `node` obejmuje `src/domain/**/*.test.ts`.
- Konsumenci: T04 (storage: typy rekordów, `DEFAULT_ASSET_CLASSES`), T05–T07 (UI: walidacja, `parseAmountInput`, `formatMoney`, `buildPortfolioSnapshot`).

## Kontrakty

Wszystkie eksporty publiczne przechodzą przez `src/domain/index.ts`. Kwoty to liczby całkowite w groszach (`Number.isSafeInteger`).

### `src/domain/shared/result.ts`

```ts
export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
export const ok: <T>(value: T) => Result<T, never>;
export const err: <E>(error: E) => Result<never, E>;
```

### `src/domain/shared/money.ts`

```ts
export type CurrencyCode = string; // ISO 4217, trzy wielkie litery
export const BASE_CURRENCY: CurrencyCode; // 'PLN' (D1)
export function isCurrencyCode(value: string): boolean;
export function isAmountMinor(value: number): boolean; // Number.isSafeInteger
export function sumMinor(values: readonly number[]): number; // rzuca RangeError, gdy wynik nie jest safe integer
export type AmountParseError = 'empty' | 'invalidFormat' | 'tooManyDecimals' | 'outOfRange';
export function parseAmountInput(input: string): Result<number, AmountParseError>;
export function formatMoney(amountMinor: number, currency: CurrencyCode, locale?: string): string; // domyślnie 'pl-PL', Intl.NumberFormat style currency
```

`parseAmountInput`: przycina spacje; akceptuje separator dziesiętny `,` lub `.`, maks. 2 miejsca po przecinku, separatory tysięcy jako spacja, twarda spacja (`\u00A0`, `\u202F`) albo brak, przy czym separator stoi tylko przed grupą dokładnie 3 cyfr (`'12 34'` → `invalidFormat`); opcjonalny znak `-` na początku. Bez arytmetyki zmiennoprzecinkowej: parsowanie na częściach całkowitej i ułamkowej jako stringach.

### `src/domain/shared/dates.ts`

```ts
export type IsoDate = string; // 'YYYY-MM-DD'
export function isIsoDate(value: string): boolean; // format + istniejąca data kalendarzowa (29.02 tylko w latach przestępnych)
export function compareIsoDate(a: IsoDate, b: IsoDate): number; // <0, 0, >0
```

### `src/domain/shared/apportion.ts`

```ts
// Dzieli `total` jednostek proporcjonalnie do nieujemnych całkowitych wag metodą największych reszt.
// Suma wyniku === total, gdy suma wag > 0; w przeciwnym razie same zera.
// Remis reszt: wygrywa niższy indeks. Wagi ujemne lub niecałkowite → RangeError.
export function apportion(weights: readonly number[], total: number): number[];
```

### `src/domain/capital/types.ts`

```ts
interface RecordMeta { id: string; createdAt: string; updatedAt: string; importBatchId?: string }
export interface AssetClass extends RecordMeta { name: string; color: string; order: number; archived: boolean }
export interface Holding extends RecordMeta { assetClassId: string; name: string; currency: CurrencyCode; note?: string; order: number; archived: boolean }
export interface Valuation extends RecordMeta { holdingId: string; date: IsoDate; amountMinor: number; currency: CurrencyCode }
```

`createdAt`/`updatedAt` to ISO datetime nadawane przez warstwę `app/` (domena nie czyta zegara ani nie generuje id).

### `src/domain/capital/defaults.ts`

```ts
export const DEFAULT_ASSET_CLASSES: ReadonlyArray<Pick<AssetClass, 'name' | 'color' | 'order'>>;
```

Dokładnie 4 pozycje w kolejności `order` 0–3: `Akcje`, `Obligacje`, `Krypto`, `Gotówka`; kolory jako `#rrggbb`, parami różne. Nie są specjalne w modelu (D9).

### `src/domain/capital/validation.ts`

```ts
export type ValidationCode = 'required' | 'tooLong' | 'invalidColor' | 'invalidDate' | 'invalidAmount' | 'invalidCurrency' | 'currencyMismatch';
export interface ValidationIssue { field: string; code: ValidationCode }
export type AssetClassInput = Pick<AssetClass, 'name' | 'color'>;
export type HoldingInput = Pick<Holding, 'assetClassId' | 'name' | 'currency' | 'note'>;
export type ValuationInput = Pick<Valuation, 'date' | 'amountMinor' | 'currency'>;
export function validateAssetClass(input: AssetClassInput): Result<AssetClassInput, ValidationIssue[]>;
export function validateHolding(input: HoldingInput): Result<HoldingInput, ValidationIssue[]>;
export function validateValuation(input: ValuationInput, holding: Pick<Holding, 'currency'>): Result<ValuationInput, ValidationIssue[]>;
```

Reguły: `name` przycięty, 1–60 znaków (`required` / `tooLong`); zwrócona wartość ma przycięte `name` i `note`, pusty `note` → `undefined`; `note` maks. 500 znaków; `color` = `#rrggbb` (wielkość liter dowolna); `assetClassId` niepusty; `currency` przez `isCurrencyCode`; `date` przez `isIsoDate`; `amountMinor` przez `isAmountMinor` (ujemne dozwolone, D6); waluta wyceny ≠ waluta pozycji → `currencyMismatch`. Funkcja zbiera wszystkie problemy naraz, nie tylko pierwszy.

### `src/domain/capital/portfolio.ts`

```ts
export function latestValuation(valuations: readonly Valuation[], holdingId: string): Valuation | undefined;

export interface HoldingSlice { holdingId: string; name: string; valueMinor: number; shareBp: number; inChart: boolean }
export interface ClassSlice { assetClassId: string; name: string; color: string; valueMinor: number; shareBp: number; inChart: boolean; holdings: HoldingSlice[] }
export interface PortfolioSnapshot {
  currency: CurrencyCode;
  totalMinor: number;          // suma netto wszystkich bieżących wycen (z ujemnymi)
  chartTotalMinor: number;     // suma składników dodatnich (podstawa udziałów)
  lastValuationDate: IsoDate | null;
  classes: ClassSlice[];       // aktywne klasy wg `order`, także puste
  unvaluedHoldingIds: string[]; // aktywne pozycje bez żadnej wyceny, wg kolejności klas i `order`
  hasNegative: boolean;
}
export function buildPortfolioSnapshot(input: {
  assetClasses: readonly AssetClass[];
  holdings: readonly Holding[];
  valuations: readonly Valuation[];
  currency: CurrencyCode;
}): PortfolioSnapshot;
```

Reguły `buildPortfolioSnapshot`:
1. Pomija klasy `archived`, pozycje `archived` i pozycje należące do klasy zarchiwizowanej lub nieistniejącej.
2. Bieżąca wartość pozycji = `latestValuation` (najnowsza `date`; remis daty → najnowszy `createdAt`; remis obu → ostatni w tablicy).
3. `valueMinor` klasy = suma bieżących wartości jej pozycji (pozycje bez wyceny nie wchodzą do sumy).
4. Udziały w punktach bazowych (`shareBp`, 10000 = 100,00%) liczone przez `apportion` na wartościach `> 0`; elementy `≤ 0` mają `shareBp: 0` i `inChart: false`. Udziały klas sumują się do 10000; udziały pozycji w klasie są liczone względem `chartTotalMinor` całego portfela (nie klasy) osobnym `apportion` na wszystkich dodatnich pozycjach, więc też sumują się do 10000. Gdy `chartTotalMinor === 0`: wszystkie `shareBp` = 0.
5. `lastValuationDate` = maksimum `date` bieżących wycen uwzględnionych pozycji; `null`, gdy brak.
6. Wycena w walucie innej niż `input.currency` → `RangeError` (w MVP blokuje to walidacja; D1).
7. Wejście nie jest mutowane.

## Pliki

Tworzone lub zmieniane (pełna lista; poza nią nic nie zmieniasz):

```
src/domain/index.ts                       (re-eksporty publicznego API)
src/domain/shared/result.ts
src/domain/shared/money.ts                + money.test.ts
src/domain/shared/dates.ts                + dates.test.ts
src/domain/shared/apportion.ts            + apportion.test.ts
src/domain/capital/types.ts
src/domain/capital/defaults.ts            + defaults.test.ts
src/domain/capital/validation.ts          + validation.test.ts
src/domain/capital/portfolio.ts           + portfolio.test.ts
```

`src/domain/smoke.test.ts` może zostać albo zostać usunięty (wtedy dopisz to w raporcie).

## Ograniczenia

- Bez nowych zależności npm.
- Bez `Date.now()`, `new Date()` bez argumentu, `Math.random()`, `crypto.randomUUID()` w `src/domain/**`.
- Bez arytmetyki zmiennoprzecinkowej na kwotach: żadnego `parseFloat`, `* 100`, `toFixed`. Jedyny wyjątek: `formatMoney` może przekazać `amountMinor / 100` do `Intl.NumberFormat` (tylko wyświetlanie).
- TDD: najpierw czerwone testy dla każdego pliku z logiką, potem implementacja.
- Testy w środowisku `node`; `formatMoney` testowany po normalizacji spacji (`/[\u00A0\u202F]/g → ' '`), bo `Intl` używa twardych spacji.
- Bez zmian w `storage/`, `app/`, `ui/` i w konfiguracji.

## Kryteria akceptacji

1. `npm ci && npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → kod 0; `ci.yml` zielone na SHA z pakietu.
2. Testy pokrywają co najmniej przypadki z tabeli niżej; wszystkie zielone.
3. `grep -rnE "Date\.now|Math\.random|randomUUID|parseFloat|new Date\(\)" src/domain --include=*.ts --exclude=*.test.ts` → brak wyników.

| Plik testu | Przypadek | Oczekiwane |
| ---------- | --------- | ---------- |
| `money.test.ts` | `parseAmountInput('1 234,56')` | `ok(123456)` |
|  | `'1234.5'`, `'0,05'`, `'-12,30'`, `'  7 '`, `'1\u00A0000'` | `ok(123450)`, `ok(5)`, `ok(-1230)`, `ok(700)`, `ok(100000)` |
|  | `''`, `'   '` | `err('empty')` |
|  | `'12,345'` | `err('tooManyDecimals')` |
|  | `'abc'`, `'1,2,3'`, `'--5'`, `'1 2 3,4.5'` | `err('invalidFormat')` |
|  | `'99999999999999999999'` | `err('outOfRange')` |
|  | `formatMoney(1234567, 'PLN')` po normalizacji spacji | `'12 345,67 zł'` |
|  | `formatMoney(123456, 'PLN')` | `'1234,56 zł'` (polska norma: 4 cyfry bez separatora) |
|  | `formatMoney(-500, 'PLN')` po normalizacji | `'-5,00 zł'` |
|  | `sumMinor([Number.MAX_SAFE_INTEGER, 1])` | rzuca `RangeError` |
|  | `isCurrencyCode('PLN')`, `('pln')`, `('PL')` | `true`, `false`, `false` |
| `dates.test.ts` | `isIsoDate('2026-12-19')`, `('2028-02-29')` | `true`, `true` |
|  | `('2026-02-29')`, `('2026-13-01')`, `('2026-1-05')`, `('19.12.2026')` | `false` ×4 |
|  | `compareIsoDate('2026-01-02','2026-01-10')` | `< 0` |
| `apportion.test.ts` | `apportion([1,1,1], 10000)` | `[3334, 3333, 3333]` |
|  | `apportion([50, 30, 20], 10000)` | `[5000, 3000, 2000]` |
|  | `apportion([0, 0], 10000)` | `[0, 0]` |
|  | `apportion([], 10000)` | `[]` |
|  | `apportion([2, 1, 1], 10)` | suma 10, `[5, 3, 2]` (remis reszt → niższy indeks) |
|  | `apportion([-1, 2], 100)`, `apportion([1.5], 100)` | `RangeError` |
| `defaults.test.ts` | nazwy i kolejność | `['Akcje','Obligacje','Krypto','Gotówka']`, `order` 0–3, kolory `#rrggbb` unikalne |
| `validation.test.ts` | klasa `{ name: '  ', color: 'red' }` | `err` z `required` (name) i `invalidColor` (color) naraz |
|  | klasa z nazwą 61 znaków | `tooLong` |
|  | klasa `{ name: ' Akcje ', color: '#AABBCC' }` | `ok`, `name === 'Akcje'` |
|  | pozycja z `note: '   '` | `ok`, `note === undefined` |
|  | pozycja z `currency: 'pln'` | `invalidCurrency` |
|  | wycena `amountMinor: -100000` | `ok` (D6) |
|  | wycena `amountMinor: 1.5` | `invalidAmount` |
|  | wycena `date: '2026-02-30'` | `invalidDate` |
|  | wycena `currency: 'EUR'` przy pozycji `PLN` | `currencyMismatch` |
| `portfolio.test.ts` | pusty portfel (0 klas) | `totalMinor 0`, `chartTotalMinor 0`, `lastValuationDate null`, `classes []` |
|  | 4 klasy, brak pozycji | 4 klasy z `valueMinor 0`, `shareBp 0`, `inChart false` |
|  | klasy A (pozycje 60 000 i 15 000), B (25 000) | A `shareBp 7500`, B `2500`; pozycje 6000/1500/2500; `totalMinor 100000` |
|  | trzy równe pozycje w trzech klasach | udziały `3334/3333/3333`, suma 10000 |
|  | pozycja z dwiema wycenami 2026-11-01 (10 000) i 2026-12-01 (12 000) | wartość 12 000, `lastValuationDate '2026-12-01'` |
|  | dwie wyceny tej samej daty, różny `createdAt` | wygrywa późniejszy `createdAt` |
|  | pozycja ujemna −20 000 obok dodatniej 80 000 | `totalMinor 60000`, `chartTotalMinor 80000`, ujemna `inChart false`, `shareBp 0`, `hasNegative true` |
|  | pozycja bez wyceny | w `unvaluedHoldingIds`, nie zmienia sum ani daty |
|  | pozycja i klasa `archived` | pominięte w sumach, udziałach, dacie i `unvaluedHoldingIds` |
|  | pozycja wskazująca nieistniejącą klasę | pominięta |
|  | wycena `EUR` przy `currency: 'PLN'` | rzuca `RangeError` |
|  | wejście zamrożone `Object.freeze` (głęboko) | brak wyjątku, wynik poprawny |

## Review Focus

- Czy `parseAmountInput` nigdy nie przechodzi przez float (np. `'0,29'` musi dać dokładnie `29`, `'1,10'` → `110`).
- Czy udziały pozycji i klas zawsze sumują się do 10000 przy dowolnej liczbie elementów i przy wartościach ujemnych lub zerowych.
- Czy `latestValuation` jest deterministyczne przy remisach i niezależne od kolejności wejścia (poza ostatnim remisem).
- Czy `src/domain/index.ts` eksportuje całe API z sekcji „Kontrakty” i nic z warstw wyższych.
