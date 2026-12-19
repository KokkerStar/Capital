# T08 — Kopia zapasowa: eksport i import JSON

## Status

`proposed` · czeka na akceptację Człowieka (razem z decyzją D12 w [`PLAN.md`](../../PLAN.md) §8)

## Cel

Użytkownik pobiera jednym kliknięciem plik z kopią wszystkich swoich danych i odtwarza z niego dane na tym samym albo innym urządzeniu. Import najpierw sprawdza cały plik i pokazuje, co zostanie wczytane. Dopiero po potwierdzeniu zastępuje dane w jednej transakcji. Błędny plik nigdy nie zmienia bazy.

## Kontekst

- [`PLAN.md`](../../PLAN.md): §4 (zasady wspólne, `schemaVersion` w bazie i w backupie), §6 (nowszy `schemaVersion` → odmowa; błąd importu → transakcja wycofana), §8 D0b, D1, D3, **D12 (proponowana w tym PR)**.
- Na `main`: typy i walidacja domeny (`AssetClass`, `Holding`, `Valuation`, `AppSettings`, `isIsoDate`, `isAmountMinor`, `isCurrencyCode`, `BASE_CURRENCY`, `Result`), storage v1 (`openCapitalDb`, `SCHEMA_VERSION = 1`, repozytoria), `CapitalService` + `CapitalProvider` z `version`, nawigacja widoków w `App.tsx` (T07).
- `.gitignore` już blokuje `capital-backup-*.json`.
- Poza zakresem: scalanie danych (merge), szyfrowanie pliku, automatyczna kopia przed importem (T20), przypomnienia o kopii i `storage.persist` (T09), import XLSX/CSV (Etap 3).

## Kontrakty

### Domena: `src/domain/backup/`

```ts
// backup.ts
export const BACKUP_FORMAT = 'capital-backup';
export const BACKUP_SCHEMA_VERSION = 1; // musi być równe storage SCHEMA_VERSION (test w storage)

export interface BackupData {
  settings: AppSettings;
  assetClasses: AssetClass[];
  holdings: Holding[];
  valuations: Valuation[];
}

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  schemaVersion: number;
  exportedAt: string; // ISO datetime, przekazywane parametrem
  data: BackupData;
}

export type BackupIssueCode =
  | 'invalidJson'        // tekst nie jest poprawnym JSON
  | 'notCapitalBackup'   // brak/inna wartość `format` albo brak `data`
  | 'newerSchema'        // schemaVersion > BACKUP_SCHEMA_VERSION
  | 'unsupportedSchema'  // schemaVersion nie jest liczbą całkowitą ≥ 1
  | 'invalidField'       // pole brakuje albo ma zły typ/format
  | 'duplicateId'        // powtórzone id w obrębie store'a
  | 'missingReference'   // holding.assetClassId / valuation.holdingId wskazuje nieistniejący rekord
  | 'unsupportedCurrency'; // waluta inna niż BASE_CURRENCY (D1)

export interface BackupIssue {
  path: string; // np. 'data.holdings[3].assetClassId', '' dla całego pliku
  code: BackupIssueCode;
}

export function serializeBackup(data: BackupData, exportedAt: string): string;
export function parseBackup(text: string): Result<BackupFile, BackupIssue[]>;
export function backupFileName(today: IsoDate): string; // '2026-12-20' → 'capital-backup-2026-12-20.json'
export function countBackup(data: BackupData): { assetClasses: number; holdings: number; valuations: number };
```

Reguły:
- `serializeBackup`: `JSON.stringify(file, null, 2)` + `'\n'`. Rekordy w każdej tablicy posortowane po `id` (deterministyczny plik). Pola w kolejności z typów.
- `parseBackup` sprawdza **cały** plik i zwraca **wszystkie** problemy (nie przerywa na pierwszym), z wyjątkiem błędów na poziomie pliku (`invalidJson`, `notCapitalBackup`, `newerSchema`, `unsupportedSchema`), które kończą walidację od razu.
- Rekordy: `id`, `createdAt`, `updatedAt` niepuste stringi; `importBatchId` opcjonalny string; `name` niepusty po `trim` i ≤ 60 znaków; `color` `#rrggbb`; `order` liczba całkowita ≥ 0; `archived` boolean; `note` opcjonalny string ≤ 500; `date` przez `isIsoDate`; `amountMinor` przez `isAmountMinor` (bezpieczna liczba całkowita); `currency` = `BASE_CURRENCY`, inaczej `unsupportedCurrency`; `settings.id === 'app'`, `settings.baseCurrency === BASE_CURRENCY`, `locale` niepusty string.
- Parser kopiuje **tylko znane pola** (nieznane pola są pomijane bez błędu) i ustawia `settings.schemaVersion = BACKUP_SCHEMA_VERSION`.
- Starsze schematy: dziś nie istnieją (v1 jest pierwsza). Kod ma miejsce na migracje w pamięci (`migrateBackup(file)` jako tożsamość dla v1), żeby T12 dodało v1→v2.
- Domena bez `Date.now()`: `exportedAt` i `today` przychodzą parametrem.

### Storage: `src/storage/backup.ts`

```ts
export async function exportAll(db: CapitalDatabase): Promise<BackupData>;      // jedna transakcja readonly na 4 store'y
export async function replaceAll(db: CapitalDatabase, data: BackupData): Promise<void>; // jedna transakcja readwrite: clear ×4, put wszystkich
```

- `replaceAll` jest atomowe: błąd w dowolnym `put` przerywa transakcję i baza zostaje jak przed wywołaniem.
- Eksport z `src/storage/index.ts`.

### App: `src/app/capitalService.ts`

```ts
export interface ImportPreview {
  file: BackupFile;
  incoming: { assetClasses: number; holdings: number; valuations: number };
  current: { assetClasses: number; holdings: number; valuations: number };
}

interface CapitalService {
  // … bez zmian …
  exportBackup(): Promise<{ fileName: string; json: string }>;               // exportedAt = now(), nazwa z today()
  previewImport(text: string): Promise<Result<ImportPreview, BackupIssue[]>>; // bez zapisu
  importBackup(file: BackupFile): Promise<void>;                              // replaceAll(file.data)
}
```

- Opakowanie w `CapitalProvider` podbija `version` po udanym `importBackup`. `exportBackup` i `previewImport` nie podbijają.

### UI

- **Nawigacja** (`App.tsx`): trzeci przycisk „Kopia zapasowa”.
- **Ekran** `BackupScreen.tsx` (`h2` „Kopia zapasowa”):
  - Opis: „Kopia to plik JSON z wszystkimi Twoimi danymi. Zostaje na Twoim urządzeniu; aplikacja nigdzie go nie wysyła.”
  - **Eksport**: przycisk „Pobierz kopię” → `exportBackup()` → `Blob` (`application/json`) → `URL.createObjectURL` → kliknięcie tymczasowego `<a download={fileName}>` → `URL.revokeObjectURL`. Po sukcesie `role="status"`: „Pobrano plik {fileName}.”
  - **Import**: `<input type="file" accept="application/json,.json">` z etykietą „Wczytaj kopię z pliku”. Plik > 10 MB → błąd bez czytania. Tekst przez `file.text()` → `previewImport`.
    - Błędy: lista `role="alert"` z nagłówkiem „Nie można wczytać tego pliku. Dane nie zostały zmienione.”, maks. 10 pozycji + „…i jeszcze {n} problemów”. Mapowanie kodów: `invalidJson` → „Plik nie jest poprawnym plikiem JSON.”; `notCapitalBackup` → „To nie jest kopia zapasowa Capital.”; `newerSchema` → „Kopia pochodzi z nowszej wersji aplikacji. Odśwież aplikację i spróbuj ponownie.”; `unsupportedSchema` → „Nieobsługiwana wersja kopii.”; `invalidField` → „Błędna wartość: {path}”; `duplicateId` → „Powtórzony identyfikator: {path}”; `missingReference` → „Brak powiązanego rekordu: {path}”; `unsupportedCurrency` → „Nieobsługiwana waluta: {path}”; za duży plik → „Plik jest za duży (maks. 10 MB).”
    - Podgląd (sukces): „Kopia z dnia {formatIsoDate(exportedAt[0..10])}: {a} klas, {h} pozycji, {v} wycen.” i ostrzeżenie „Wczytanie zastąpi wszystkie obecne dane ({a'} klas, {h'} pozycji, {v'} wycen).” Przyciski: „Zastąp dane”, „Najpierw pobierz obecne dane” (eksport), „Anuluj”. Bez okien dialogowych przeglądarki.
    - Po „Zastąp dane”: `importBackup` → `role="status"` „Dane przywrócone z kopii.”, pole pliku wyczyszczone.
  - Wyjątki serwisu w `try/catch` → `role="alert"` z `texts.commandError`.
- Teksty w `src/ui/texts.ts`; style w `src/ui/styles.css`.

## Pliki

Tworzone lub zmieniane (pełna lista; poza nią nic nie zmieniasz):

```
src/domain/backup/backup.ts       + backup.test.ts
src/domain/index.ts
src/storage/backup.ts             + backup.test.ts
src/storage/index.ts
src/app/capitalService.ts         + capitalService.test.ts
src/app/CapitalProvider.tsx       + CapitalProvider.test.tsx
src/app/index.ts
src/ui/App.tsx                    + App.test.tsx
src/ui/BackupScreen.tsx           + BackupScreen.test.tsx
src/ui/texts.ts
src/ui/styles.css
src/domain/backup/test-fixtures.ts (syntetyczne BackupData dla testów wszystkich warstw)
```

## Ograniczenia

- Bez nowych zależności npm.
- Granice warstw bez zmian; `JSON.parse` tylko w domenie (`parseBackup`), Blob/URL/File tylko w `ui/`.
- `now`/`today` tylko przez `AppDeps`.
- Fixtures wyłącznie syntetyczne (np. „Fundusz A”, „Lokata B”); żadnych prawdziwych danych.
- TDD: domena → storage → serwis/provider → UI.

## Kryteria akceptacji

1. `npm ci && npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → kod 0; `ci.yml` zielone na SHA z pakietu.
2. Testy z tabeli niżej istnieją i są zielone.
3. `grep -rn "JSON.parse" src --include=*.ts --include=*.tsx | grep -v src/domain/backup/` → brak wyników (testy dozwolone, jeśli potrzebne: opisz w raporcie).
4. Ręcznie na `npm run preview`: dodaj dane → „Pobierz kopię” → wyczyść dane witryny (DevTools) → przeładuj → wczytaj plik → po „Zastąp dane” pulpit pokazuje te same wartości co przed eksportem. Wczytanie pliku z ręcznie zepsutą kwotą pokazuje błąd i nie zmienia danych. Dowód: opis w raporcie.

| Plik testu | Przypadek | Oczekiwane |
| ---------- | --------- | ---------- |
| `domain/backup/backup.test.ts` | round-trip `parseBackup(serializeBackup(d, t))` | `ok`, `data` deep-equal `d` (posortowane po `id`), `exportedAt === t` |
|  | `serializeBackup` dwa razy dla tych samych danych w innej kolejności | identyczny tekst |
|  | `'nie json'` | `err([{ path: '', code: 'invalidJson' }])` |
|  | `{}` i `{ format: 'inny' }` | `notCapitalBackup` |
|  | `schemaVersion: 2` / `0` / `'1'` | `newerSchema` / `unsupportedSchema` / `unsupportedSchema` |
|  | `amountMinor: 12.5` w `valuations[1]` | issue `{ path: 'data.valuations[1].amountMinor', code: 'invalidField' }` |
|  | dwa problemy w różnych rekordach | oba w wyniku |
|  | dwa rekordy z tym samym `id` w `holdings` | `duplicateId` z path drugiego |
|  | `holding.assetClassId` nieistniejący / `valuation.holdingId` nieistniejący | `missingReference` |
|  | `currency: 'EUR'` | `unsupportedCurrency` |
|  | nieznane pole `extra` w rekordzie | `ok`, pole pominięte |
|  | rekord zarchiwizowany i `importBatchId` | zachowane |
|  | `backupFileName('2026-12-20')` | `'capital-backup-2026-12-20.json'` |
| `storage/backup.test.ts` | `exportAll` po seedzie + dane | wszystkie 4 store'y, także zarchiwizowane |
|  | `replaceAll` na bazie z innymi danymi | po operacji `exportAll` deep-equal wejściu; stare rekordy usunięte |
|  | `replaceAll` z rekordem bez `id` na końcu `valuations` (rzutowanie typu) | odrzucenie; `exportAll` równe stanowi sprzed wywołania |
|  | `SCHEMA_VERSION === BACKUP_SCHEMA_VERSION` | prawda |
| `capitalService.test.ts` | `exportBackup()` z `now`/`today` stałymi | `fileName` z `today`; `parseBackup(json)` → `ok`, `exportedAt === now()` |
|  | `previewImport` poprawnego tekstu | `ok` z `incoming` i `current`; baza bez zmian |
|  | `previewImport` błędnego tekstu | `err`; baza bez zmian |
|  | export z bazy A → `importBackup` do bazy B → export z B | `data` identyczne |
| `CapitalProvider.test.tsx` | `useHoldings()` po `importBackup` przez serwis z kontekstu | re-render z pozycjami z kopii |
| `BackupScreen.test.tsx` (przez `<App dbName>`) | „Pobierz kopię” (mock `URL.createObjectURL`, spy na `click`) | `download` = `capital-backup-{dziś}.json`; komunikat „Pobrano plik …” |
|  | wczytanie poprawnego pliku (`userEvent.upload`) | podgląd z liczbami; dane bez zmian do potwierdzenia |
|  | „Zastąp dane” | „Dane przywrócone z kopii.”; widok klas pokazuje pozycje z kopii |
|  | „Anuluj” w podglądzie | dane bez zmian, podgląd znika |
|  | plik `nie json` | alert „Nie można wczytać…” + „Plik nie jest poprawnym plikiem JSON.” |
|  | plik z 12 błędnymi kwotami | 10 pozycji + „…i jeszcze 2 problemów” |
|  | plik > 10 MB (sztuczny `size`) | „Plik jest za duży (maks. 10 MB).”; `previewImport` nie wołane |

## Review Focus

- Atomowość `replaceAll` (jedna transakcja na 4 store'y, test z błędem w środku).
- Walidacja całego pliku przed zapisem; żaden rekord z pliku nie trafia do bazy bez przejścia przez `parseBackup`.
- Deterministyczny plik i round-trip bez strat (zarchiwizowane, `importBatchId`, `note`).
- Brak danych użytkownika poza przeglądarką: tylko lokalny `Blob`/`download`, brak `fetch`.
