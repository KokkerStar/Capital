# T18 — Parser importu XLSX/CSV do surowych wierszy

## Status

`proposed` · czeka na akceptację Człowieka (razem z rozstrzygnięciem D8 w [`PLAN.md`](../../PLAN.md) §8) · plan zostanie dopisany po akceptacji

## Cel

Aplikacja potrafi odczytać plik `.xlsx` albo `.csv` wybrany przez użytkownika i zamienić go na surowe arkusze z wierszami komórek, w Web Workerze, bez żadnego zapisu. Mapowanie i walidację zrobi T19, kreator i zapis T20.

## Kontekst

- [`PLAN.md`](../../PLAN.md): §1 Etap 3, §5 (struktura arkusza referencyjnego), §6 przypadki brzegowe; §8 D0b, **D8 (rozstrzygana w tym PR)**.
- Repo jest publiczne: żaden prawdziwy plik nie trafia do repo (`.gitignore` blokuje `*.xlsx`, `*.csv` poza `tests/fixtures`). Testy budują syntetyczne pliki w kodzie.
- Poza zakresem: mapowanie kolumn i kategorii, walidacja, raport (T19); UI, zapis, `importBatches`, kopia przed importem, cofanie (T20); format `.xls` i `.xlsm`.

## Kontrakty

### Domena (czysta, bez bibliotek)

Nowy katalog `src/domain/import/`, eksport przez `src/domain/index.ts`:

```ts
/** Komórka po normalizacji: daty jako ISO `YYYY-MM-DD`, puste jako null. */
export type RawCell = string | number | boolean | null;
export interface RawSheet { name: string; rows: RawCell[][] }
export interface RawWorkbook { source: 'xlsx' | 'csv'; fileName: string; sheets: RawSheet[] }
export type ImportParseError = 'unsupportedType' | 'tooLarge' | 'empty' | 'unreadable';

export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 50_000; // na arkusz

/** CSV (podzbiór RFC 4180): cudzysłowy, "" w cudzysłowie, CRLF/LF, separator `;` albo `,` wykryty z pierwszego wiersza. */
export function parseCsv(text: string): RawCell[][];

/** Przycina puste wiersze i kolumny na końcu, zamienia '' na null, trimuje tekst. */
export function trimRows(rows: readonly RawCell[][]): RawCell[][];

/** Rozpoznanie typu po rozszerzeniu (bez rozróżniania wielkości liter): .xlsx → 'xlsx', .csv → 'csv', inne → null. */
export function importSourceOf(fileName: string): 'xlsx' | 'csv' | null;
```

Reguły CSV:
- Liczby nie są zgadywane: każda komórka CSV to tekst (albo `null`); interpretację kwot i dat (`1 234,56`, `24.12.2026`) robi T19.
- BOM UTF-8 jest pomijany.

### App

Nowy katalog `src/app/import/`:

```ts
/** Rdzeń, testowalny w Vitest bez Workera. */
export function parseWorkbookBytes(
  bytes: ArrayBuffer,
  fileName: string,
): Promise<Result<RawWorkbook, ImportParseError>>;

/** Publiczne API: uruchamia `importWorker.ts` (Vite `new Worker(new URL(...), { type: 'module' })`). */
export function parseImportFile(file: File): Promise<Result<RawWorkbook, ImportParseError>>;
```

- Kolejność sprawdzeń: typ (`unsupportedType`), rozmiar > `MAX_IMPORT_BYTES` (`tooLarge`), odczyt (`unreadable` przy każdym wyjątku biblioteki lub złym kodowaniu), brak arkusza z danymi albo arkusz ponad `MAX_IMPORT_ROWS` wierszy (`empty` / `tooLarge`).
- XLSX: wszystkie arkusze w kolejności z pliku, przez `read-excel-file` (D8). Komórka `Date` → ISO z części UTC; liczby i wartości logiczne bez zmian; tekst przycięty.
- CSV: dekodowanie UTF-8 (`TextDecoder` z `fatal: true`); przy błędzie próba `windows-1250` (eksport z polskiego Excela); jeden arkusz o nazwie pliku bez rozszerzenia.
- Worker zwraca wynik przez `postMessage` i kończy pracę; błąd Workera → `unreadable`.
- `app/import` nie importuje `storage/` (T18 nic nie zapisuje).

## Pliki

```
package.json, package-lock.json                (read-excel-file; fflate jako devDependency do fixtures)
PLAN.md                                        (D8)
src/domain/import/types.ts                     (nowy)
src/domain/import/csv.ts                       + csv.test.ts   (nowe)
src/domain/import/rows.ts                      + rows.test.ts  (nowe)
src/domain/index.ts
src/app/import/parseWorkbook.ts                + parseWorkbook.test.ts   (nowe)
src/app/import/importWorker.ts                 (nowy)
src/app/import/parseImportFile.ts              (nowy)
src/app/import/test-xlsx.ts                    (nowy: budowa syntetycznego .xlsx przez fflate, tylko testy)
src/app/index.ts
```

## Ograniczenia

- Jedna nowa zależność produkcyjna (`read-excel-file`, MIT) i jedna deweloperska (`fflate`); nic poza tym.
- Biblioteka XLSX ładowana tylko w Workerze: główny chunk nie rośnie (sprawdzić w `npm run build`).
- Brak sieci i telemetrii; plik nie opuszcza przeglądarki.
- Fixtures wyłącznie syntetyczne, budowane w kodzie testu („Wpływ A”, „Wydatek B”, „Oszczędność C”, kwoty i daty zmyślone); żadnych plików `.xlsx` w repo.
- TDD: domena → app.

## Kryteria akceptacji

1. `npm ci && npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → kod 0; `ci.yml` zielone; w `dist/` osobny plik Workera, główny chunk bez kodu `read-excel-file`.
2. `npm audit --omit=dev` nie zgłasza podatności high/critical.
3. Testy z tabeli niżej istnieją i są zielone; dotychczasowe przechodzą.

| Plik testu | Przypadek | Oczekiwane |
| ---------- | --------- | ---------- |
| `csv.test.ts` | separator `;` i `,`; pola w cudzysłowie z `;`, `""` i nową linią; CRLF; BOM | poprawne wiersze i kolumny |
|  | pusty tekst / same puste linie | `[]` |
| `rows.test.ts` | puste wiersze i kolumny na końcu, `''`, spacje | przycięte, `null` w miejscu pustych |
|  | `importSourceOf` | `.XLSX`, `.csv` rozpoznane; `.xls`, `.json`, brak rozszerzenia → `null` |
| `parseWorkbook.test.ts` | syntetyczny `.xlsx` z arkuszami „Budget Planning” i „Budget Tracking” (struktura z §5: nagłówki, daty, kwoty, tekst) | 2 arkusze w kolejności; daty jako `YYYY-MM-DD`, liczby jako `number`, tekst przycięty |
|  | CSV UTF-8 z polskimi znakami / CSV `windows-1250` | ten sam wynik tekstowy |
|  | plik `.xls` / 11 MB / uszkodzony zip / arkusz bez danych | `unsupportedType` / `tooLarge` / `unreadable` / `empty` |

## Review Focus

- Brak zapisu i brak importu `storage/` w `app/import`.
- Daty bez przesunięcia strefy czasowej (część UTC).
- Rozmiar bundla: biblioteka tylko w chunku Workera.
- Fixtures syntetyczne, zero prawdziwych danych.
