# T20 — Zapis importu i cofanie paczki (schemat v3)

## Status

`approved` · zaakceptowane przez Człowieka 2026-12-24 (razem z D23) · plan: [`T20-import-commit.plan.md`](T20-import-commit.plan.md)

## Cel

Aplikacja zapisuje poprawne wiersze raportu z T19 **atomowo**, jako jedną paczkę importu z `importBatchId`, i potrafi tę paczkę w całości cofnąć. Kreator w UI powstaje w T21; tu są storage, migracja v3, kopia zapasowa v3 i przypadki użycia w `app/`.

## Kontekst

- [`PLAN.md`](../../PLAN.md): §1 Etap 3, §4 model Etapu 3 (`importBatches`), §6 przypadki brzegowe; §8 D0b, D12, D14, D22, **D23**.
- T19: `TransactionImportReport`, `CategoryResolution`, `categoryKeyId` w `src/domain/import/`.
- Wzorce: migracja `migrateToV2`, `exportAll` / `replaceAll`, `parseBackup` (migracja v1 w pamięci), `createCapitalService` (`AppDeps.now/newId`).
- Poza zakresem: UI kreatora, wybór arkusza i mapowania, lista paczek w UI (T21).

## Kontrakty

### Domena

```ts
// src/domain/import/types.ts
export interface ImportBatch extends Omit<RecordMeta, 'importBatchId'> {
  source: 'xlsx' | 'csv';
  fileName: string;
  importedAt: string;               // ISO date-time z deps.now()
  counts: { transactions: number; categories: number };
  backupRef: string;                // nazwa pliku kopii pobranej przed importem
}

// src/domain/backup/backup.ts
export const BACKUP_SCHEMA_VERSION = 3;
// BackupData + importBatches: ImportBatch[]; kopia v1 i v2 → importBatches: [] (migracja w pamięci).
// Walidacja: importBatchId w transakcjach i kategoriach może wskazywać paczkę spoza kopii (bez błędu).
```

### Storage (schemat v3)

- `SCHEMA_VERSION = 3`; `migrateToV3`: store `importBatches` (`keyPath: 'id'`), indeks `by-importBatch` (`importBatchId`) w `transactions` i `budgetCategories`, `settings.schemaVersion = 3`. Dane v2 nietknięte.
- `exportAll` / `replaceAll` obejmują `importBatches` (8 store'ów, jedna transakcja).
- Nowe:

```ts
/** Jedna transakcja readwrite na budgetCategories, transactions, importBatches: całość albo nic. */
export function commitImportBatch(db, input: {
  batch: ImportBatch; categories: BudgetCategory[]; transactions: Transaction[];
}): Promise<void>;

/** Usuwa transakcje paczki i jej kategorie bez innych odwołań; usuwa rekord paczki. Jedna transakcja. */
export function deleteImportBatch(db, batchId: string): Promise<{ transactions: number; categories: number; keptCategories: number }>;

export function listImportBatches(db): Promise<ImportBatch[]>; // od najnowszego importedAt
```

Kategoria paczki zostaje (`keptCategories`), gdy używa jej transakcja spoza paczki albo wpis planu.

### App (`CapitalService` + `CapitalProvider`)

```ts
commitTransactionImport(input: {
  report: TransactionImportReport;
  resolutions: ReadonlyMap<string, CategoryResolution>;
  source: 'xlsx' | 'csv';
  fileName: string;
  backupRef: string;
  skipDuplicates: boolean;
}): Promise<Result<ImportBatch, 'nothingToImport' | 'staleCategories' | 'invalidDraft'>>;

undoImportBatch(batchId: string): Promise<Result<{ transactions: number; categories: number; keptCategories: number }, 'notFound'>>;
listImportBatches(): Promise<ImportBatch[]>;
```

Reguły `commitTransactionImport`:
- Szkice: `report.drafts`, bez duplikatów, gdy `skipDuplicates`. Pusto → `nothingToImport`.
- Kategorie: `existing` musi wskazywać istniejącą, aktywną kategorię tego samego rodzaju, inaczej `staleCategories`. `create` → nowa kategoria (`validateBudgetCategory`, `order` na końcu rodzaju, `archived: false`, `importBatchId`). Nazwa zajęta w międzyczasie przez aktywną kategorię → `staleCategories`.
- Transakcje: `validateTransaction` dla każdej (`currency: BASE_CURRENCY`, `importBatchId`). Jakikolwiek błąd → `invalidDraft`, nic nie zapisane.
- Paczka: `counts` z zapisanych rekordów, `id` / `createdAt` / `updatedAt` / `importedAt` z `deps`.
- Po sukcesie i po cofnięciu provider robi `bump()`.

## Pliki

```
PLAN.md                                   (D23, T20/T21 w §7, §4 Etap 3)
docs/tasks/T19-import-domain.md           (status done)
docs/tasks/T20-import-commit.md           (ten plik)
src/domain/import/types.ts
src/domain/backup/backup.ts               + backup.test.ts
src/domain/index.ts
src/storage/db.ts, migrations.ts          + db.test.ts, migrations.test.ts
src/storage/backup.ts                     + backup.test.ts
src/storage/importBatches.ts              + importBatches.test.ts   (nowe)
src/storage/index.ts
src/app/capitalService.ts                 + capitalService.test.ts
src/app/CapitalProvider.tsx               + CapitalProvider.test.tsx
src/app/index.ts
```

## Ograniczenia

- Granice warstw bez zmian: `app/` jedyny importuje `storage/`.
- Zapis i cofanie w jednej transakcji IndexedDB; wyjątek w połowie = baza bez zmian.
- TDD: domena (backup v3) → storage (migracja, commit, delete) → app.
- Fixtures syntetyczne.

## Kryteria akceptacji

1. `npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → kod 0; CI zielone.
2. Testy z tabeli istnieją i są zielone; dotychczasowe przechodzą.

| Plik testu | Przypadek | Oczekiwane |
| ---------- | --------- | ---------- |
| `migrations.test.ts` | baza v2 z danymi → v3 | dane v2 bez zmian, store `importBatches` i indeksy istnieją, `schemaVersion: 3` |
| `backup.test.ts` (domain) | kopia v2 / v1 | wczytana z `importBatches: []`; round-trip v3 z paczką |
| `backup.test.ts` (storage) | `exportAll` → `replaceAll` | 8 store'ów, dane identyczne |
| `importBatches.test.ts` | commit z błędem w połowie (duplikat id) | żaden rekord nie zapisany |
|  | delete paczki | usuwa tylko jej transakcje; kategoria z ręczną transakcją lub wpisem planu zostaje |
| `capitalService.test.ts` | commit z `create` i `existing`, `skipDuplicates` | poprawne liczby, `importBatchId` na rekordach, `backupRef` zapisany |
|  | zarchiwizowana kategoria `existing` / nazwa zajęta / pusty raport | `staleCategories` / `staleCategories` / `nothingToImport`, baza bez zmian |
|  | undo → ponowne undo | liczby usuniętych; potem `notFound` |
| `CapitalProvider.test.tsx` | commit i undo | hooki transakcji i kategorii odświeżone |

## Review Focus

- Atomowość (jedna transakcja na commit i na delete).
- Migracja v3 i kopia v3 kompatybilne wstecz.
- Cofnięcie nie rusza danych spoza paczki.
