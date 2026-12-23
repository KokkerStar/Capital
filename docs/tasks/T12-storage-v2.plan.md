# T12 — Plan wdrożenia: storage v2

> Dla Budowniczego. Kontrakty, tabela testów i kryteria są w [`T12-storage-v2.md`](T12-storage-v2.md); plan ustala kolejność i warunki ukończenia. Każdy krok: czerwony test → kod → `npm test` zielone. Jeden commit na krok (`feat(t12): …`).

**Cel:** baza v2 z budżetem, migracja bez strat, repozytoria, backup v2 z obsługą plików v1.

**Gałąź:** `t12-storage-v2` od świeżego `main`.

## Kroki

### 1. Domena: typy i backup v2

- `AppSettings.budget?: BudgetSettings`.
- `src/domain/backup/test-fixtures.ts`: dodaj do fixture 2 kategorie (income, expense; jedna zarchiwizowana), 2 wpisy planu i 3 transakcje (jedna z `details`, jedna z `importBatchId`), a do `settings` pole `budget`. Zostaw też fixture v1 bez budżetu.
- `backup.ts`: `BACKUP_SCHEMA_VERSION = 2`, `migrateBackup` v1 → v2, walidatory nowych rekordów, `duplicatePlanEntry`, referencje, rozszerzone `countBackup` i `serializeBackup`.
- Testy z tabeli spec (`domain/backup/backup.test.ts`). Istniejące testy, które sprawdzają `schemaVersion: 1` w wyniku, przestaw na 2.
- **Gotowe, gdy:** `npx vitest run src/domain` zielone.

### 2. Storage: schemat i migracja

- `db.ts`: `SCHEMA_VERSION = 2`, typy 3 nowych store'ów i indeksów w `CapitalDB`.
- `migrations.ts`: `migrateToV2(db, tx)` tworzy store'y i indeksy. Potem w tej samej transakcji `tx.objectStore('settings').get('app')`; jeśli jest, `put({ ...settings, schemaVersion: 2 })`. Uwaga: `upgrade` w `idb` jest synchroniczny względem otwarcia, więc operacje na `tx` rób bez `await` poza transakcją (żądania IDB w obrębie `versionchange` są w porządku).
- Test migracji: otwórz bazę przez surowe `indexedDB.open(name, 1)` z migracją v1 (`runMigrations(db, 0, 1, tx)`), zapisz rekordy v1, zamknij, potem `openCapitalDb({ name })`. Porównaj rekordy deep-equal i sprawdź `objectStoreNames`.
- `seed.ts`: `schemaVersion` z `SCHEMA_VERSION` (już tak jest) i test nowej bazy.
- **Gotowe, gdy:** `npx vitest run src/storage` zielone dla `db`/`migrations`/`seed`.

### 3. Storage: repozytoria budżetu

- Funkcje z kontraktu. Sortowania w JS po odczycie (jak w v1). `listTransactions` z `from`/`to` przez `IDBKeyRange.bound(from, to)` na `by-date` (otwarte końce → `lowerBound`/`upperBound`).
- `putPlanEntry` polega na unikalnym indeksie. Test sprawdza, że drugi wpis z tą samą parą rzuca i nie zapisuje się.
- **Gotowe, gdy:** testy `repositories.test.ts` zielone.

### 4. Storage: backup 7 store'ów

- `exportAll` i `replaceAll` na 7 store'ach w jednej transakcji. Kolejność `put`: najpierw kategorie budżetu, potem wpisy planu i transakcje (nie jest to wymagane przez IDB, ale ułatwia czytanie).
- Test atomowości z błędnym rekordem na końcu `transactions`.
- **Gotowe, gdy:** testy `storage/backup.test.ts` zielone.

### 5. App i UI kopii

- `previewImport` zwraca rozszerzone liczniki (typ z `countBackup`).
- `BackupScreen.tsx`: część „budżet: …” tylko przy liczbach > 0; liczebniki `pluralPl` (kategoria/kategorie/kategorii, wpis planu/wpisy planu/wpisów planu, transakcja/transakcje/transakcji).
- Testy `capitalService.test.ts` (round-trip A → B z budżetem) i `BackupScreen.test.tsx`.
- **Gotowe, gdy:** `npm test` zielone w całości.

### 6. Weryfikacja

- `npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → 0.
- Kryterium 3 (migracja w przeglądarce): zbuduj `main` sprzed T12, uruchom `vite preview`, dodaj dane i pobierz kopię. Potem zbuduj `t12-storage-v2` i uruchom `vite preview` na tym samym porcie w tej samej przeglądarce. Sprawdź dane, pulpit i import starej kopii. Jeśli przeglądarka agenta tego nie pozwala, opisz to w raporcie; Architekt powtórzy scenariusz Playwrightem.
- **Gotowe, gdy:** PR z raportem i pakietem przekazania, CI zielone.

## Review Focus

Jak w specyfikacji: migracja bez strat w jednej transakcji, unikalność (kategoria, miesiąc), atomowość na 7 store'ach, wczytywanie plików v1, granice warstw.
