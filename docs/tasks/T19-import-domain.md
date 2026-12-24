# T19 — Domena importu: mapowanie, walidacja, raport dry-run

## Status

`approved` · zaakceptowane przez Człowieka 2026-12-24 (razem z D22) · plan: [`T19-import-domain.plan.md`](T19-import-domain.plan.md)

## Cel

Z surowego arkusza z T18 aplikacja buduje **raport dry-run** importu transakcji: które kolumny są czym, które kategorie z pliku trafią do istniejących, a które powstaną, które wiersze są poprawne, a które błędne i dlaczego. Nic nie jest zapisywane; zapis i kreator robi T20.

## Kontekst

- [`PLAN.md`](../../PLAN.md): §1 Etap 3, §4 model `transactions` / `budgetCategories`, §5 zakładka **Budget Tracking**; §8 D0b, D8, **D22**.
- T18: `RawSheet`, `RawCell` w `src/domain/import/types.ts`.
- Istniejące funkcje do użycia: `parseAmountInput`, `isIsoDate`, `validateTransaction`, `validateBudgetCategory`, `BASE_CURRENCY`.
- Poza zakresem: import siatki planu (Budget Planning), import ustawień, UI, zapis, `importBatches`, kopia przed importem, cofanie (T20).

## Kontrakty

Wszystko w `src/domain/import/`, czyste funkcje, eksport przez `src/domain/index.ts`.

```ts
export type ImportField = 'date' | 'kind' | 'category' | 'amount' | 'details';
export const REQUIRED_IMPORT_FIELDS: readonly ImportField[]; // date, kind, category, amount

/** headerRow: indeks (od 0) wiersza nagłówka; columns: indeks kolumny dla pola. */
export interface ColumnMapping { headerRow: number; columns: Partial<Record<ImportField, number>> }

/** Szuka nagłówka w pierwszych 20 wierszach: pierwszy wiersz z ≥ 3 rozpoznanymi polami. Brak → null. */
export function guessColumnMapping(sheet: RawSheet): ColumnMapping | null;

/** Czy mapowanie ma wszystkie pola wymagane i każda kolumna jest użyta najwyżej raz. */
export function isMappingComplete(mapping: ColumnMapping): boolean;

export function parseImportDate(cell: RawCell): IsoDate | null;
export function parseImportAmount(cell: RawCell): Result<number, 'invalidAmount' | 'mustBePositive'>;
export function parseImportKind(cell: RawCell): BudgetKind | null;

/** Klucz kategorii z pliku: rodzaj + nazwa porównywana bez wielkości liter i zbędnych spacji. */
export interface ImportCategoryKey { kind: BudgetKind; name: string }
export type CategoryResolution =
  | { action: 'existing'; categoryId: string }
  | { action: 'create' }
  | { action: 'skip' };

/** Domyślnie: aktywna kategoria tego samego rodzaju o tej samej nazwie → existing; inaczej create. */
export function suggestCategoryResolutions(
  keys: readonly ImportCategoryKey[],
  categories: readonly BudgetCategory[],
): Map<string, CategoryResolution>; // klucz mapy: categoryKeyId(key)
export function categoryKeyId(key: ImportCategoryKey): string;

export type ImportIssueCode =
  | 'required' | 'invalidDate' | 'invalidKind' | 'invalidAmount' | 'mustBePositive' | 'tooLong';
export interface ImportRowIssue { row: number; field: ImportField; code: ImportIssueCode } // row: numer wiersza w arkuszu od 1, jak w Excelu

export interface ImportTransactionDraft {
  row: number;
  date: IsoDate; kind: BudgetKind; categoryKey: ImportCategoryKey;
  amountMinor: number; details?: string;
  duplicateOfExisting: boolean;
}

export interface TransactionImportReport {
  drafts: ImportTransactionDraft[];      // wiersze poprawne, bez pominiętych
  issues: ImportRowIssue[];              // posortowane po row, potem field
  categoryKeys: ImportCategoryKey[];     // unikalne, w kolejności pierwszego wystąpienia (także z wierszy błędnych)
  newCategories: ImportCategoryKey[];    // te z resolution = create, użyte przez drafts
  counts: { dataRows: number; valid: number; invalid: number; skipped: number; empty: number; duplicates: number };
}

/** Dry-run: bez efektów ubocznych, deterministyczny. */
export function buildTransactionImport(input: {
  sheet: RawSheet;
  mapping: ColumnMapping;
  resolutions: ReadonlyMap<string, CategoryResolution>;
  categories: readonly BudgetCategory[];
  transactions: readonly Transaction[];   // do wykrycia duplikatów
}): TransactionImportReport;
```

Reguły:

- **Nagłówki** (bez wielkości liter, przycięte; pl i en): `date` = Date, Data; `kind` = Type, Typ, Rodzaj; `category` = Category, Kategoria; `amount` = Amount, Kwota; `details` = Details, Opis, Szczegóły, Notatka. Kolumny Balance / Saldo / Effective Date / Data efektywna są ignorowane (liczy je aplikacja).
- **Data**: tekst ISO `YYYY-MM-DD`; `DD.MM.YYYY`, `DD-MM-YYYY`, `DD/MM/YYYY` (dzień i miesiąc 1–2 cyfry); liczba całkowita = numer seryjny Excela (system 1900, 1–2958465). Data nieistniejąca (31.02) → `null`.
- **Kwota**: liczba z XLSX → grosze przez zaokrąglenie `x × 100`, gdy różnica ≤ 1e-6, inaczej `invalidAmount`; tekst → usunięcie `zł`, `PLN`, spacji i NBSP, potem `parseAmountInput`. Kwota ≤ 0 → `mustBePositive` (D22). Waluta zawsze `BASE_CURRENCY`.
- **Rodzaj** (bez wielkości liter): income = Income, Wpływ, Wpływy, Przychód, Przychody; expense = Expense, Expenses, Wydatek, Wydatki; savings = Savings, Saving, Oszczędność, Oszczędności.
- **Wiersze**: wszystkie po `headerRow`. Wiersz, w którym wszystkie zmapowane komórki są puste → `empty` (bez błędu). Wiersz z kategorią `skip` → `skipped` (bez błędu, także gdy ma inne błędy). Każdy inny wiersz dostaje wszystkie swoje błędy naraz (nie tylko pierwszy).
- **Kategoria**: nazwa przycięta, wielokrotne spacje zredukowane do jednej; pusta → `required`; > 60 znaków → `tooLong`. Kategoria bez prawidłowego rodzaju nie tworzy klucza.
- **Opis**: przycięty; pusty → brak pola; > 500 znaków → `tooLong`.
- **Duplikat**: istniejąca transakcja z tą samą datą, rodzajem, kategorią (`existing`), kwotą i opisem → `duplicateOfExisting: true`. Duplikat to ostrzeżenie, nie błąd: liczony w `duplicates` i w `valid`.
- `dataRows = valid + invalid + skipped` (`empty` osobno).

## Pliki

```
PLAN.md                                         (D22)
docs/tasks/T18-import-parser.md                 (status done)
docs/tasks/T19-import-domain.md                 (ten plik)
src/domain/import/types.ts
src/domain/import/csv.ts          + csv.test.ts           (puste wiersze zachowane dla numeracji)
src/domain/import/mapping.ts      + mapping.test.ts       (nowe)
src/domain/import/cells.ts        + cells.test.ts         (nowe)
src/domain/import/categories.ts   + categories.test.ts    (nowe)
src/domain/import/transactions.ts + transactions.test.ts  (nowe)
src/domain/index.ts
```

## Ograniczenia

- Tylko `src/domain/`: bez Reacta, storage, bibliotek i `Date.now()`.
- Fixtures syntetyczne („Wpływ A”, „Wydatek B”, „Oszczędność C”, zmyślone kwoty i daty); budowane w kodzie testu.
- TDD: cells → mapping → categories → transactions.
- Bez zmian schematu i formatu kopii.

## Kryteria akceptacji

1. `npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → kod 0; CI zielone.
2. Testy z tabeli istnieją i są zielone; dotychczasowe przechodzą.

| Plik testu | Przypadek | Oczekiwane |
| ---------- | --------- | ---------- |
| `csv.test.ts` | pusty wiersz w środku pliku | zachowany jako `[null]`, numery wierszy zgodne z plikiem |
| `cells.test.ts` | daty: ISO, `24.12.2026`, `1/2/2026`, serial `46380`, `31.02.2026`, tekst, `true` | ISO albo `null` |
|  | kwoty: `1234.5`, `0.1+0.2`, `"1 234,56 zł"`, `"1234,567"`, `0`, `-5`, `"abc"`, `null` | grosze albo właściwy błąd |
|  | rodzaje pl/en, wielkość liter, nieznany | `BudgetKind` albo `null` |
| `mapping.test.ts` | nagłówek w wierszu 3 po tytule; nagłówki pl; kolumny w innej kolejności; brak nagłówka | poprawne indeksy / `null` |
|  | `isMappingComplete`: brak pola wymaganego, ta sama kolumna dwa razy | `false` |
| `categories.test.ts` | ta sama nazwa inną wielkością liter i spacjami; ta sama nazwa w innym rodzaju; kategoria zarchiwizowana | jeden klucz; dwa klucze; `create` zamiast archiwalnej |
| `transactions.test.ts` | arkusz z poprawnymi, pustymi, błędnymi (kilka błędów w wierszu) i pominiętymi wierszami | `counts`, `issues` z numerami wierszy jak w Excelu, `drafts` |
|  | duplikat istniejącej transakcji | `duplicateOfExisting: true`, liczony w `valid` i `duplicates` |
|  | `newCategories` | tylko `create` użyte w poprawnych wierszach |
|  | wejście niezmienione, dwa wywołania → ten sam wynik | czysta funkcja |

## Review Focus

- Numery wierszy w `issues` zgodne z tym, co użytkownik widzi w Excelu.
- Zaokrąglenia kwot z liczb zmiennoprzecinkowych.
- Brak prawdziwych nazw kategorii w testach.
