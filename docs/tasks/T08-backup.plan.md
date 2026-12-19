# T08 — Plan wdrożenia: kopia zapasowa JSON

> Dla Budowniczego. Kontrakty, tabela testów i kryteria są w [`T08-backup.md`](T08-backup.md); plan ustala kolejność i warunki ukończenia kroków. Każdy krok: czerwony test → kod → `npm test` zielone. Jeden commit na krok (`feat(t08): …`).

**Cel:** eksport wszystkich danych do pliku JSON i import z pełną walidacją, podglądem i atomowym zastąpieniem (D12).

**Gałąź:** `t08-backup` od świeżego `main`.

## Mapa plików

| Warstwa | Plik | Odpowiedzialność |
| ------- | ---- | ---------------- |
| domain | `backup/test-fixtures.ts` | syntetyczne `BackupData` (2 klasy, 3 pozycje w tym 1 zarchiwizowana z `note`, 4 wyceny w tym 1 z `importBatchId`) |
| domain | `backup/backup.ts` | format, `serializeBackup`, `parseBackup`, `migrateBackup`, `backupFileName`, `countBackup` |
| storage | `backup.ts` | `exportAll`, `replaceAll` (jedna transakcja) |
| app | `capitalService.ts`, `CapitalProvider.tsx` | `exportBackup`, `previewImport`, `importBackup` (+ `bump`) |
| ui | `BackupScreen.tsx`, `App.tsx` | ekran, pobieranie pliku, wybór pliku, podgląd, błędy |

## Kroki

### 1. Domena: serializacja i nazwa pliku

- Fixture + testy: round-trip, determinizm kolejności, `backupFileName`, `countBackup`.
- `serializeBackup` sortuje kopie tablic po `id` (nie mutuje wejścia).
- **Gotowe, gdy:** te testy zielone.

### 2. Domena: `parseBackup`

- Testy błędów z tabeli spec (poziom pliku, pola, duplikaty, referencje, waluta, nieznane pola, zachowanie `archived`/`importBatchId`/`note`).
- Struktura: `JSON.parse` w `try/catch` → nagłówek pliku → `migrateBackup` (tożsamość dla v1) → walidatory rekordów zbierające issues z `path` → duplikaty → referencje. Każdy walidator zwraca nowy obiekt tylko ze znanymi polami.
- Walidatory piszesz od zera dla kształtu rekordu (nie używaj `validateAssetClass` itp. — te walidują formularze, nie pełne rekordy), ale reużyj `isIsoDate`, `isAmountMinor`, `BASE_CURRENCY`.
- Eksport z `src/domain/index.ts`.
- **Gotowe, gdy:** `npx vitest run src/domain` zielone.

### 3. Storage: `exportAll` i `replaceAll`

- `db.transaction(['settings','assetClasses','holdings','valuations'], mode)`; w `replaceAll` najpierw `clear()` ×4, potem `put` wszystkich, na końcu `await tx.done`. Nie łap błędów wewnątrz transakcji (ma się przerwać).
- Testy z tabeli spec, w tym rekord bez `id` → odrzucenie i stan sprzed wywołania; `SCHEMA_VERSION === BACKUP_SCHEMA_VERSION`.
- **Gotowe, gdy:** `npx vitest run src/storage` zielone.

### 4. App: serwis i provider

- `exportBackup`: `exportAll` → `serializeBackup(data, now())`, `fileName = backupFileName(today())`.
- `previewImport`: `parseBackup(text)` → przy `ok` policz `incoming` (`countBackup`) i `current` (z `exportAll`). Bez zapisu.
- `importBackup(file)`: `replaceAll(db, file.data)`. Provider: `bump()` po sukcesie.
- Testy z tabeli spec (w tym A → B round-trip na dwóch bazach `fake-indexeddb`).
- **Gotowe, gdy:** testy `src/app` zielone.

### 5. UI: ekran kopii

- `App.tsx`: trzeci przycisk nawigacji „Kopia zapasowa”.
- `BackupScreen.tsx` wg spec. Pobieranie: helper w komponencie (`Blob` → `createObjectURL` → `<a>` dodany do `document.body`, `click()`, usunięty → `revokeObjectURL`).
- Import: limit 10 MB sprawdzany na `file.size` przed `file.text()`; po „Zastąp dane” i „Anuluj” wyczyść `input.value` (ref), żeby ten sam plik dało się wybrać ponownie.
- Testy `BackupScreen.test.tsx` z tabeli spec: `vi.stubGlobal`/`vi.spyOn(URL, 'createObjectURL')`, spy na `HTMLAnchorElement.prototype.click`; plik przez `new File([text], 'kopia.json', { type: 'application/json' })` i `userEvent.upload`; duży plik przez `Object.defineProperty(file, 'size', { value: 10 * 1024 * 1024 + 1 })`.
- **Gotowe, gdy:** `npm test` zielone w całości.

### 6. Weryfikacja końcowa

- `npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → 0.
- `grep -rn "JSON.parse" src --include=*.ts --include=*.tsx | grep -v src/domain/backup/` → pusto.
- Scenariusz ręczny z kryterium 4 (eksport → wyczyszczenie danych witryny → import → te same wartości na pulpicie; zepsuty plik → błąd, dane bez zmian).
- **Gotowe, gdy:** PR z raportem i pakietem przekazania, CI zielone.

## Review Focus

Jak w specyfikacji: atomowość `replaceAll`, pełna walidacja przed zapisem, deterministyczny i bezstratny round-trip, brak wysyłki danych poza przeglądarkę.
