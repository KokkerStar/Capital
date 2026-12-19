# T09 — Plan wdrożenia: domknięcie MVP i `v0.1.0`

> Dla Budowniczego. Kontrakty, tabela testów i kryteria są w [`T09-mvp-hardening.md`](T09-mvp-hardening.md); plan ustala kolejność i warunki ukończenia. Każdy krok: czerwony test → kod → `npm test` zielone. Jeden commit na krok (`feat(t09): …` / `fix(t09): …`).

**Cel:** błędy z komunikatem, poprawna struktura i teksty, trwałe przechowywanie na żądanie, mniejsza paczka, wydanie `v0.1.0`.

**Gałąź:** `t09-mvp-hardening` od świeżego `main`.

## Kroki

### 1. Domena: `pluralPl` i `unvaluedHoldings` (C3, B3)

- `src/domain/shared/plural.ts` + test z tabeli spec (`Intl.PluralRules('pl-PL')`: `one` → `forms.one`, `few` → `forms.few`, reszta → `forms.many`).
- `portfolio.ts`: `unvaluedHoldingIds` → `unvaluedHoldings: { holdingId, name }[]`; popraw istniejące testy i jedyne użycie w `DashboardScreen.tsx` (tymczasowo mapując nazwy z nowego pola).
- **Gotowe, gdy:** `npx vitest run src/domain` zielone, `npm run typecheck` zielone.

### 2. Storage: `onBlocking` (A2)

- `openCapitalDb({ name, onBlocking })`: w `blocking` najpierw zamknij połączenie (jak dziś), potem `onBlocking?.()`.
- Test: otwórz bazę, potem `indexedDB.open(name, SCHEMA_VERSION + 1)` → `onBlocking` raz, pierwsze połączenie zamknięte (np. `db.transaction` rzuca `InvalidStateError`).
- **Gotowe, gdy:** `npx vitest run src/storage` zielone.

### 3. App: status `outdated`, `SnapshotState`, hooki list, persistence (A2–A4, D1)

- `CapitalProvider`: przekaż `onBlocking` → `setStatus({ state: 'error', reason: 'outdated' })`.
- `usePortfolioSnapshot(): SnapshotState`; usuń `console.error`.
- `useAssetClasses`/`useHoldings`: wzorzec z `useValuations` (stan z kluczem opcji; zwracaj `undefined`, gdy klucz się nie zgadza).
- `src/app/persistence.ts` + testy z mockiem `StorageManager`.
- **Gotowe, gdy:** testy `src/app` zielone.

### 4. UI: błędy komend i nagłówki (A1, C1)

- `AssetClassItem`, `HoldingItem`, `ArchivedSection`: `try/catch` przy każdej komendzie; stan `commandFailed` → `<p role="alert">{texts.commandError}</p>` przy elemencie; przy edycji formularz zostaje otwarty.
- Nagłówki klas i sekcji archiwum `h3`; jedyny `h2` to tytuł ekranu w `App.tsx`. Dostosuj liczniki nagłówków w testach.
- **Gotowe, gdy:** testy `ClassesScreen` i `ValuationsPanel` zielone.

### 5. UI: jedno zapytanie o wyceny (B1)

- `ClassesScreen`: `useValuations()` → `useMemo` mapa `holdingId → latestValuation(...)`; przekaż przez `AssetClassItem` do `HoldingItem` jako `latest`.
- `HoldingItem`: usuń `useValuations`; „Brak wyceny”, gdy `latest` brak.
- Test ze spy (1 wywołanie `listValuations` bez `holdingId`).
- **Gotowe, gdy:** testy zielone, `grep useValuations src/ui/HoldingItem.tsx` pusto.

### 6. UI: pulpit (A3, B2, B3)

- `DashboardScreen`: obsługa `SnapshotState` (`loading`/`error`/`ready`); nazwy z `snapshot.unvaluedHoldings`; usuń `useHoldings`.
- `const AllocationChart = lazy(() => import('./AllocationChart'))` + `<Suspense fallback={<div className="allocation-chart-placeholder" aria-hidden="true" />}>` (240×240 w CSS). `AllocationChart.tsx`: `export default AllocationChart` obok nazwanego eksportu.
- **Gotowe, gdy:** testy `DashboardScreen` zielone; `npm run build` bez ostrzeżenia o chunku > 500 kB.

### 7. UI: kopia i trwałość (C2, C3, D1, A2 w `App`)

- `BackupScreen`: `formatLocalDateTime` (eksportowany z pliku na potrzeby testu), liczebniki przez `pluralPl`, sekcja „Przechowywanie danych” z `getPersistenceState`/`requestPersistence` (wstrzykiwalne w testach przez mock modułu `../app` albo przez `vi.stubGlobal('navigator', …)`).
- `App.tsx`: dla `reason: 'outdated'` komunikat A2 zamiast nawigacji i ekranów.
- **Gotowe, gdy:** `npm test` zielone w całości.

### 8. Wydanie i weryfikacja

- `package.json` → `0.1.0` (także `package-lock.json` przez `npm version 0.1.0 --no-git-tag-version`); `CHANGELOG.md`; sekcja „Funkcje (v0.1.0)” w `README.md`.
- `npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → 0; rozmiary chunków w raporcie.
- Checklista MVP z kryterium 5 (✅/❌ w raporcie).
- W pakiecie przekazania instrukcja dla Człowieka: po merge'u _Releases › Draft a new release_ → tag `v0.1.0` na `main`, tytuł „Capital 0.1.0”, opis = sekcja z `CHANGELOG.md`.
- **Gotowe, gdy:** PR z raportem i pakietem przekazania, CI zielone.

## Review Focus

Jak w specyfikacji: brak nieobsłużonych obietnic, A2 zamyka połączenie i pokazuje komunikat, jedno zapytanie o wyceny, główny chunk < 500 kB z wykresem w precache, brak automatycznego `persist()`.
