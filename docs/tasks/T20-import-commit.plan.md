# T20 — plan wdrożenia

Spec: [`T20-import-commit.md`](T20-import-commit.md). Każdy krok: czerwony test → kod → `npx vitest run <katalog>` i `npm run typecheck` zielone; jeden commit na krok.

## Mapa plików

| Plik | Odpowiedzialność |
| ---- | ---------------- |
| `src/domain/import/types.ts` | `ImportBatch` |
| `src/domain/backup/backup.ts` | `BACKUP_SCHEMA_VERSION = 3`, `importBatches` w `BackupData` / `BackupCounts`, walidacja paczek, migracja v1/v2 w pamięci |
| `src/storage/db.ts`, `migrations.ts` | `SCHEMA_VERSION = 3`, store `importBatches`, indeksy `by-importBatch`, `migrateToV3` |
| `src/storage/backup.ts` | `exportAll` / `replaceAll` z 8 store'ami |
| `src/storage/importBatches.ts` | `commitImportBatch`, `deleteImportBatch`, `listImportBatches` |
| `src/app/capitalService.ts` | `commitTransactionImport`, `undoImportBatch`, `listImportBatches` |
| `src/app/CapitalProvider.tsx` | opakowanie mutacji z `bump()`, hook `useImportBatches` |

## Kroki

1. **Domena: `ImportBatch` i kopia v3.** Typ paczki; `BackupData.importBatches`; `countBackup` z `importBatches`; `parseBackup`: v1 i v2 → `importBatches: []`, v3 → walidacja pól paczki (`id` unikalne, `source`, `fileName`, `importedAt`, `counts` nieujemne całkowite, `backupRef`). **Gotowe, gdy:** testy round-trip v3 i wczytania v1/v2 zielone.
2. **Storage: migracja v3.** `migrateToV3` w `MIGRATIONS`; testy migracji v2 → v3 z danymi. Testy, które sprawdzają `version === 2`, przechodzą na `SCHEMA_VERSION`. **Gotowe, gdy:** `src/storage` zielone.
3. **Storage: kopia z 8 store'ami.** `ALL_STORES` + `importBatches` w `exportAll` / `replaceAll`. **Gotowe, gdy:** round-trip storage zielony.
4. **Storage: `importBatches.ts`.** Commit w jednej transakcji `readwrite` (`add`, nie `put`, więc kolizja id przerywa całość); delete przez indeksy `by-importBatch` z regułą zostawiania kategorii (transakcje spoza paczki, wpisy planu `by-category-month`). **Gotowe, gdy:** testy atomowości i cofania zielone.
5. **App.** Metody serwisu według reguł ze spec; provider i hook. **Gotowe, gdy:** testy serwisu i providera zielone.
6. **Weryfikacja.** lint, format:check, typecheck, test, build; PR z raportem. **Gotowe, gdy:** wszystko kod 0.

## Review Focus

- `add` zamiast `put` w commicie i wycofanie transakcji przy błędzie.
- Kopie v1/v2 wczytują się bez zmian zachowania.
