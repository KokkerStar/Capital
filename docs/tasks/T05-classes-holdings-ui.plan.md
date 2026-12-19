# T05 — app/ + UI klas i pozycji: plan wdrożenia

> **Dla Budowniczego:** realizuj zadania po kolei, odhaczając `- [ ]`. Gałąź `t05-classes-holdings-ui` od świeżego `main`. Na końcu PR z raportem i pakietem przekazania wg `AGENTS.md`.

**Cel:** pierwszy działający ekran: klasy aktywów i pozycje z dodawaniem, edycją, archiwizacją i przywracaniem, trwałe w IndexedDB, przez nową warstwę `app/`.

**Architektura:** `createCapitalService(db, deps)` to czyste przypadki użycia nad repozytoriami T04 i walidacją T03. `CapitalProvider` otwiera bazę, robi seed i udostępnia przez jeden kontekst `{ status, service, version }`; serwis w kontekście jest opakowany tak, że każda udana komenda podbija `version`, a hooki `use*` czytają dane ponownie przy zmianie `version`. UI zna tylko `app/` i `domain/`.

**Stack:** React 19, TypeScript 6.0, Vitest 5 (projekt `dom`), Testing Library + `@testing-library/user-event` 14, `fake-indexeddb`.

**Spec:** [`T05-classes-holdings-ui.md`](T05-classes-holdings-ui.md)

## Global Constraints

- Jedyna nowa zależność: `@testing-library/user-event@^14` (dev).
- `src/ui/**` importuje tylko `react`, `../app` i `../domain`. Testy UI też nie importują `storage/` (lint); bazę czyszczą przez `indexedDB.deleteDatabase(name)`.
- `src/app/**` importuje `storage/` wyłącznie przez `'../storage'` (indeks), żeby `vi.mock('../storage', …)` w testach działał jednym wywołaniem.
- Domyślne `AppDeps`: `now = () => new Date().toISOString()`, `newId = () => crypto.randomUUID()`; wyłącznie w `src/app/capitalService.ts`.
- Teksty UI tylko w `src/ui/texts.ts`. Bez `alert`/`confirm`/`prompt`.
- Każdy test: unikalna nazwa bazy (`capital-test-${crypto.randomUUID()}`), sprzątanie w `afterEach`.

## Review Focus

1. Szybkie dwie komendy pod rząd (np. dwa „Dodaj”) → lista pokazuje obie, bez migotania starszego wyniku: hooki ignorują odpowiedzi z poprzedniego efektu (flaga `cancelled` w cleanup). Test w Task 3.
2. `StrictMode`: dokładnie 4 klasy i zamknięte pierwsze połączenie. Test w Task 3.
3. Nieistniejące `id` w `update*`/`set*Archived` → `NotFoundError`, a nie zapis „pustego” rekordu. Test w Task 2.
4. Zarchiwizowana klasa nie przyjmuje nowych pozycji (także przez serwis, nie tylko przez UI). Test w Task 2.
5. Fokus: po dodaniu wraca do pola nazwy; po Escape/Anuluj w edycji wraca do przycisku „Edytuj” tego elementu. Test w Task 5.

---

### Task 1: Zależność i teksty

**Files:**
- Modify: `package.json`, `package-lock.json`
- Create: `src/ui/texts.ts`

**Interfaces:**
- Produces: `export const texts` (obiekt `as const` z tekstami ekranu: tytuły sekcji, etykiety pól, przyciski, stany ładowania/błędu); `export function validationMessage(code: ValidationCode): string`; `export function itemLabel(action: 'edit' | 'archive' | 'restore', kind: 'class' | 'holding', name: string): string` (np. `itemLabel('archive','class','Akcje')` → `'Archiwizuj klasę Akcje'`).

- [ ] **Step 1:** `npm i -D @testing-library/user-event@^14`.
- [ ] **Step 2:** `texts.ts` z komunikatami: `required` → „To pole jest wymagane.”, `tooLong` → „Tekst jest za długi.”, `invalidColor` → „Wybierz poprawny kolor.”, pozostałe kody → komunikat ogólny „Nieprawidłowa wartość.”. Stany: `loading` „Wczytywanie…”, `storageUnavailable` „Ta przeglądarka nie pozwala zapisywać danych lokalnie (np. w trybie prywatnym). Otwórz Capital w zwykłym oknie.”, `unknown` „Coś poszło nie tak. Odśwież stronę.”.
- [ ] **Step 3:** `npm run typecheck` → 0. Commit `chore(t05): user-event and ui texts`.

### Task 2: `capitalService` (TDD)

**Files:**
- Create: `src/app/capitalService.ts`, `src/app/capitalService.test.ts`

**Interfaces:**
- Consumes: `openTestDb`, `closeAndDeleteDb` z `src/storage/test-utils.ts` (dozwolone w testach `app/`), `ensureSeeded`, repozytoria T04, `validateAssetClass`, `validateHolding`, `BASE_CURRENCY`.
- Produces: dokładnie kontrakt ze specyfikacji (`AppDeps`, `CommandResult`, `CapitalService`, `createCapitalService`, `NotFoundError`).

- [ ] **Step 1: Testy (czerwone)** — `import 'fake-indexeddb/auto'`; `beforeEach`: `openTestDb()` + `ensureSeeded` z deterministycznymi `deps` (`now` zwraca kolejne `'2026-12-19T10:00:0N.000Z'`, `newId` → `'id-N'`). Przypadki: wszystkie wiersze `capitalService.test.ts` z tabeli specyfikacji oraz:
  - `setAssetClassArchived('nie-ma', true)` → odrzuca `NotFoundError`;
  - `updateHolding` przenoszący pozycję do innej aktywnej klasy → zapisane nowe `assetClassId`, `order` bez zmian.
- [ ] **Step 2:** `npm test -- src/app/capitalService` → FAIL.
- [ ] **Step 3:** Implementacja. `order` liczony z `list*({ includeArchived: true })`; przy update zachowanie pól zgodnie ze specyfikacją przez spread istniejącego rekordu i nadpisanie tylko pól wejścia + `updatedAt`.
- [ ] **Step 4:** `npm test -- src/app/capitalService` → PASS. Commit `feat(t05): capital service use-cases`.

### Task 3: `CapitalProvider` i hooki (TDD)

**Files:**
- Create: `src/app/CapitalProvider.tsx`, `src/app/CapitalProvider.test.tsx`
- Modify: `src/app/index.ts`

**Interfaces:**
- Consumes: `createCapitalService`, `openCapitalDb`, `ensureSeeded`, `StorageUnavailableError` (z `'../storage'`).
- Produces: `CapitalProvider`, `useAppStatus`, `useCapitalService`, `useAssetClasses`, `useHoldings`, typ `AppStatus` — dokładnie jak w specyfikacji. `src/app/index.ts` eksportuje je oraz `NotFoundError`, typy `CapitalService`, `CommandResult`, `AppDeps`.

- [ ] **Step 1: Testy (czerwone)** — komponent testowy `Probe` renderujący status i nazwy z `useAssetClasses()`. Przypadki: wiersze `CapitalProvider.test.tsx` ze specyfikacji oraz (Review Focus 1) dwie komendy `createAssetClass` wywołane bez `await` między nimi → po `waitFor` lista zawiera obie nowe klasy. Mock błędu: `vi.mock('../storage', async (importOriginal) => ({ ...(await importOriginal()), openCapitalDb: vi.fn() }))` i w danym teście `mockRejectedValueOnce(new StorageUnavailableError())`; w pozostałych `mockImplementation` delegujące do oryginału.
- [ ] **Step 2:** `npm test -- src/app/CapitalProvider` → FAIL.
- [ ] **Step 3:** Implementacja. Efekt montowania: flaga `disposed`; po `openCapitalDb` gdy `disposed` → `db.close()` i koniec; w cleanup `disposed = true` i `db?.close()`. Opakowanie serwisu: metody `create*`/`update*` wołają `bumpVersion()` tylko gdy `result.ok`; `set*Archived` zawsze po sukcesie. `useMemo` na opakowanym serwisie. Hooki: `useEffect` zależny od `[version, ...opcje]` z flagą `cancelled`.
- [ ] **Step 4:** `npm test -- src/app` → PASS, brak ostrzeżeń `act(...)` w wyjściu. Commit `feat(t05): capital provider and hooks`.

### Task 4: `App` ze stanami

**Files:**
- Modify: `src/ui/App.tsx`, `src/ui/App.test.tsx`

**Interfaces:**
- Produces: `export function App(props: { dbName?: string }): JSX.Element` — `<main>` z `<h1>Capital</h1>`, pod nim treść zależna od `useAppStatus()`: `loading` → `texts.loading`, `error` → odpowiedni komunikat w `role="alert"`, `ready` → `<ClassesScreen />` (w tym tasku tymczasowo pusty komponent z Task 5).

- [ ] **Step 1:** Test: render `<App dbName={unique} />` → nagłówek „Capital” i po `findByRole('heading', { name: 'Akcje' })` widać klasę (po Task 5). W tym tasku sprawdź nagłówek i zniknięcie „Wczytywanie…”.
- [ ] **Step 2:** Implementacja; `CapitalProvider` owija wewnętrzny komponent czytający status. Commit `feat(t05): app shell with loading and error states`.

### Task 5: `ClassesScreen` (TDD)

**Files:**
- Create: `src/ui/ClassesScreen.tsx`, `src/ui/ClassesScreen.test.tsx`; opcjonalnie podkomponenty `src/ui/AssetClassForm.tsx`, `src/ui/AssetClassItem.tsx`, `src/ui/HoldingForm.tsx`, `src/ui/HoldingItem.tsx`, `src/ui/ArchivedSection.tsx`
- Create: `src/ui/styles.css`; Modify: `src/main.tsx` (`import './ui/styles.css'`)

**Interfaces:**
- Consumes: hooki i serwis z `../app`, `validationMessage`, `itemLabel`, `texts`.
- Produces: `export function ClassesScreen(): JSX.Element`.

- [ ] **Step 1: Testy (czerwone)** — render `<App dbName={unique} />`, `userEvent.setup()`. Przypadki: wszystkie wiersze `ClassesScreen.test.tsx` ze specyfikacji oraz Review Focus 5 (fokus po Escape wraca do `getByRole('button', { name: 'Edytuj klasę Krypto' })`). Trwałość: `unmount()`, ponowny render z tym samym `dbName`, asercje na danych.
- [ ] **Step 2:** `npm test -- src/ui` → FAIL.
- [ ] **Step 3:** Implementacja wg sekcji „UI” specyfikacji. Klasy jako `<section aria-labelledby>` z nagłówkiem `<h2>` = nazwa klasy (testy szukają po roli `heading`). Formularze jako `<form>` z `onSubmit`; błędy w `<p id=…>` wskazanym przez `aria-describedby` pola, `aria-invalid="true"` przy błędzie. Kolor klasy jako element z `aria-hidden="true"`.
- [ ] **Step 4:** `npm test` → PASS. Pełny zestaw: `npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → 0.
- [ ] **Step 5:** Ręcznie `npm run build && npm run preview`: kryterium 3 ze specyfikacji; opis w raporcie. Commit `feat(t05): classes and holdings screen`, push, PR z raportem i pakietem przekazania do Architekta.
