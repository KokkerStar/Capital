# T12 — Storage v2: migracja v1→v2, repozytoria budżetu, kopia zapasowa v2

## Status

`proposed` · czeka na akceptację Człowieka (razem z decyzją D16 w [`PLAN.md`](../../PLAN.md) §8) · plan zostanie dopisany po akceptacji

## Cel

Baza IndexedDB przechowuje dane budżetu obok danych kapitału. Istniejące dane użytkowników v1 przechodzą migrację do v2 bez strat. Repozytoria pozwalają zapisać i odczytać kategorie, wpisy planu i transakcje. Kopia zapasowa obejmuje budżet, a starsze pliki v1 nadal się wczytują. Bez ekranów budżetu: te przyjdą w T13–T15.

## Kontekst

- [`PLAN.md`](../../PLAN.md): §4 „Etap 2 (schemat v2)”, §6 (backup ze starszym `schemaVersion` → migracja w pamięci), §8 D12, D14, **D16 (proponowana w tym PR)**.
- Na `main`:
  - `src/storage/` (`openCapitalDb`, `SCHEMA_VERSION = 1`, `MIGRATIONS`, `runMigrations`, repozytoria v1, `exportAll`/`replaceAll` na 4 store'y, `ensureSeeded`);
  - `src/domain/backup/backup.ts` (`BACKUP_SCHEMA_VERSION = 1`, `migrateBackup` jako tożsamość, `parseBackup`, `serializeBackup`, `countBackup`);
  - `src/domain/budget/` z T10–T11 (`BudgetCategory`, `BudgetPlanEntry`, `Transaction`, `BudgetSettings`, walidatory).
- A2 z T09: podniesienie wersji bazy zamknie starą kartę z komunikatem „odśwież”. To oczekiwane zachowanie po wdrożeniu T12.
- Poza zakresem: UI budżetu (T13+), use-case'y budżetu w `CapitalService` (T13), łączenie z kapitałem (T16).

## Kontrakty

### Domena

`src/domain/shared/settings.ts`: `AppSettings` dostaje opcjonalne `budget?: BudgetSettings` (D16).

`src/domain/backup/backup.ts`:

```ts
export const BACKUP_SCHEMA_VERSION = 2;

export interface BackupData {
  settings: AppSettings;             // z opcjonalnym `budget`
  assetClasses: AssetClass[];
  holdings: Holding[];
  valuations: Valuation[];
  budgetCategories: BudgetCategory[]; // NOWE
  budgetPlanEntries: BudgetPlanEntry[]; // NOWE
  transactions: Transaction[];        // NOWE
}

export type BackupIssueCode = /* … jak dziś … */ | 'duplicatePlanEntry'; // druga para (categoryId, month)

export function countBackup(data: BackupData): {
  assetClasses: number; holdings: number; valuations: number;
  budgetCategories: number; budgetPlanEntries: number; transactions: number;
};
```

- `migrateBackup`: v1 → v2 dokłada puste `budgetCategories`, `budgetPlanEntries`, `transactions`. v2 bez zmian.
- Walidacja nowych rekordów w `parseBackup`, z `path` jak dotąd:
  - `budgetCategories`: pola jak w `BudgetCategory`, `kind` z listy, nazwa 1–60, `linked*` opcjonalne stringi;
  - `budgetPlanEntries`: `isIsoMonth`, `amountMinor` ≥ 0 całkowite, waluta `BASE_CURRENCY`, `categoryId` istnieje (`missingReference`), para (kategoria, miesiąc) unikalna (`duplicatePlanEntry`);
  - `transactions`: `isIsoDate`, `amountMinor` > 0 całkowite, waluta, `categoryId` istnieje (`missingReference`), `kind` równy rodzajowi kategorii (`invalidField` na `kind`), `details` opcjonalny ≤ 500;
  - `settings.budget` (jeśli jest): reguły `validateBudgetSettings` (`invalidField`).
- Kopiowane tylko znane pola, sortowanie po `id` w `serializeBackup` także dla nowych tablic.

### Storage

`src/storage/db.ts`: `SCHEMA_VERSION = 2`; `CapitalDB` dostaje store'y:

| Store | keyPath | Indeksy |
| ----- | ------- | ------- |
| `budgetCategories` | `id` | `by-kind` (`kind`) |
| `budgetPlanEntries` | `id` | `by-category-month` (`[categoryId, month]`, **unique**), `by-month` (`month`) |
| `transactions` | `id` | `by-date` (`date`), `by-category` (`categoryId`) |

`src/storage/migrations.ts`: `migrateToV2` tworzy powyższe store'y i podnosi `settings.schemaVersion` do 2, jeśli rekord istnieje (w tej samej transakcji `versionchange`). Nie dotyka danych v1.

`src/storage/repositories.ts` (nowe funkcje, eksport z `index.ts`):

```ts
listBudgetCategories(db, opts?: { includeArchived?: boolean }): Promise<BudgetCategory[]>; // kind (income, expense, savings), order, name
getBudgetCategory(db, id): Promise<BudgetCategory | undefined>;
putBudgetCategory(db, category): Promise<void>;

listPlanEntries(db, opts?: { categoryId?: string; fromMonth?: IsoMonth; toMonth?: IsoMonth }): Promise<BudgetPlanEntry[]>; // month ↑, categoryId ↑
getPlanEntry(db, categoryId, month): Promise<BudgetPlanEntry | undefined>;            // przez by-category-month
putPlanEntry(db, entry): Promise<void>;   // duplikat pary z innym id → odrzucenie (ConstraintError z unikalnego indeksu)
deletePlanEntry(db, id): Promise<void>;

listTransactions(db, opts?: { from?: IsoDate; to?: IsoDate; categoryId?: string }): Promise<Transaction[]>; // date ↑, createdAt ↑, id ↑ (D14); zakres włączny przez by-date
getTransaction(db, id): Promise<Transaction | undefined>;
putTransaction(db, tx): Promise<void>;
deleteTransaction(db, id): Promise<void>;
```

`src/storage/backup.ts`: `exportAll` i `replaceAll` obejmują 7 store'ów w jednej transakcji (atomowość jak w T08).

`src/storage/seed.ts`: bez zmian w danych (D16: brak domyślnych kategorii budżetu); nowa baza dostaje `schemaVersion: 2`.

### App i UI (tylko to, co wymusza kopia v2)

- `CapitalService.previewImport` zwraca rozszerzone liczniki (`incoming`/`current` z `countBackup`).
- `BackupScreen.tsx`: podgląd dopisuje część budżetu tylko, gdy liczby są > 0, np. „…, 2 wyceny; budżet: 3 kategorie, 12 wpisów planu, 40 transakcji.”. Liczebniki przez `pluralPl`.

## Pliki

```
src/domain/shared/settings.ts
src/domain/backup/backup.ts        + backup.test.ts   src/domain/backup/test-fixtures.ts
src/domain/index.ts
src/storage/db.ts                  + db.test.ts
src/storage/migrations.ts          + migrations.test.ts (nowy, jeśli testy migracji nie mieszczą się w db.test.ts)
src/storage/repositories.ts        + repositories.test.ts
src/storage/backup.ts              + backup.test.ts
src/storage/seed.ts                + seed.test.ts
src/storage/index.ts
src/storage/test-utils.ts
src/app/capitalService.ts          + capitalService.test.ts
src/ui/BackupScreen.tsx            + BackupScreen.test.tsx
src/ui/texts.ts
```

## Ograniczenia

- Bez nowych zależności. Granice warstw bez zmian.
- Migracja nie może zgubić ani zmienić żadnego rekordu v1. Test na bazie v1 z danymi.
- Fixtures syntetyczne („Wpływ A”, „Wydatek B”), bez nazw z `Budget Plan.xlsx`.
- TDD: domena (backup) → storage (migracja, repozytoria, backup) → app/UI.

## Kryteria akceptacji

1. `npm ci && npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → kod 0; `ci.yml` zielone na SHA z pakietu.
2. Testy z tabeli niżej istnieją i są zielone; dotychczasowe testy przechodzą (zmienione tylko tam, gdzie wymaga tego wersja 2: liczniki, `schemaVersion`).
3. Ręcznie na `npm run preview`: przeglądarka z danymi v1 (zbudowana z `main` przed T12) po wdrożeniu T12 pokazuje te same klasy, pozycje, wyceny i pulpit. Kopia pobrana przed T12 (v1) wczytuje się po T12. Dowód: opis w raporcie.

| Plik testu | Przypadek | Oczekiwane |
| ---------- | --------- | ---------- |
| `db.test.ts` / `migrations.test.ts` | baza utworzona w v1 z seedem, pozycją i 2 wycenami → otwarcie v2 | te same rekordy v1 (deep-equal); nowe 3 store'y istnieją i są puste; `settings.schemaVersion` = 2 |
|  | nowa baza od zera | wersja 2, wszystkie 7 store'ów |
|  | `runMigrations` 0 → 2 i 1 → 2 | bez wyjątku; `MIGRATIONS.length === 2` |
| `repositories.test.ts` | `putBudgetCategory` ×3 różnych rodzajów i kolejności → `listBudgetCategories` | kolejność income, expense, savings, potem `order`; zarchiwizowane tylko z `includeArchived` |
|  | `putPlanEntry` + `getPlanEntry(cat, '2026-01')` | rekord |
|  | drugi wpis z tą samą parą i innym `id` | odrzucenie; w bazie jeden wpis |
|  | `listPlanEntries({ fromMonth: '2026-02', toMonth: '2026-03' })` | tylko luty i marzec |
|  | `listTransactions({ from: '2026-01-10', to: '2026-01-20' })` | granice włącznie; kolejność date, createdAt, id |
|  | `listTransactions({ categoryId })` | tylko transakcje kategorii |
|  | `deleteTransaction`, `deletePlanEntry` | rekord znika, reszta zostaje |
| `storage/backup.test.ts` | `exportAll` po zapisaniu budżetu | 7 tablic, także zarchiwizowane kategorie |
|  | `replaceAll` z błędem w ostatniej transakcji | stan sprzed wywołania we wszystkich 7 store'ach |
| `domain/backup/backup.test.ts` | plik v1 (bez pól budżetu) | `ok`; `schemaVersion` 2; puste tablice budżetu |
|  | round-trip v2 z budżetem i `settings.budget` | `data` deep-equal |
|  | transakcja z `categoryId` nieistniejącym / z `kind` innym niż kategoria | `missingReference` / `invalidField` na `…kind` |
|  | dwa wpisy planu (ta sama kategoria i miesiąc) | `duplicatePlanEntry` z path drugiego |
|  | wpis planu `amountMinor: -1`, transakcja `amountMinor: 0` | `invalidField` dla obu |
|  | `schemaVersion: 3` | `newerSchema` |
|  | `settings.budget.lateIncomeShift.fromDay: 40` | `invalidField` |
| `capitalService.test.ts` | `previewImport` pliku v2 z budżetem | `incoming.transactions` itd. zgodne z plikiem |
|  | export z bazy A z budżetem → import do B → export z B | `data` identyczne |
| `BackupScreen.test.tsx` | podgląd pliku z 1 kategorią, 2 wpisami planu, 5 transakcjami | „budżet: 1 kategoria, 2 wpisy planu, 5 transakcji” |
|  | podgląd pliku bez budżetu | brak części „budżet” |

## Review Focus

- Migracja: brak utraty danych v1, jedna transakcja `versionchange`, `schemaVersion` w rekordzie ustawień.
- Unikalność (kategoria, miesiąc) wymuszona indeksem i walidacją backupu.
- Atomowość `replaceAll` na 7 store'ach; pliki v1 wczytują się po T12.
- Granice warstw: budżet w storage zależy tylko od `domain/`.
