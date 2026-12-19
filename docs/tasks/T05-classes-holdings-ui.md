# T05 — Warstwa app/ + UI: zarządzanie klasami i pozycjami

## Status

`proposed` · Architekt: Claude · 2026-12-19 · po akceptacji: plan krok po kroku w `T05-classes-holdings-ui.plan.md` (skill `writing-plans`), bo zadanie obejmuje dwie warstwy.

## Cel

Użytkownik otwiera aplikację, widzi swoje klasy aktywów (przy pierwszym uruchomieniu 4 domyślne) i może dodawać, edytować, archiwizować i przywracać klasy oraz pozycje w klasach. Dane trwają po przeładowaniu strony. Powstaje pierwsza wersja warstwy `app/`, przez którą UI korzysta z `domain/` i `storage/`.

## Kontekst

- [`PLAN.md`](../../PLAN.md): §1 Etap 1, §3 Architektura, §4 Model danych, §8 D1 (PLN), D7 (polski UI, teksty w jednym module), D9 (domyślne klasy bez specjalnego traktowania).
- [`AGENTS.md`](../../AGENTS.md): `ui → app → (domain, storage)`; `ui/` nigdy nie importuje `storage/` ani `idb` (pilnuje lint).
- Na `main`: domena T03 (`validateAssetClass`, `validateHolding`, typy, `BASE_CURRENCY`) i storage T04 (`openCapitalDb`, `ensureSeeded`, `list*/get*/put*`, `StorageUnavailableError`).
- Testy `src/app/**` i `src/ui/**` działają w projekcie Vitest `dom` (jsdom); z IndexedDB korzystają przez `fake-indexeddb/auto`.
- Poza zakresem: wyceny (T06), pulpit i wykres (T07), backup (T08), zmiana kolejności, ekran ustawień, router.

## Kontrakty

### `src/app/capitalService.ts` — przypadki użycia (bez Reacta)

```ts
export interface AppDeps { now: () => string; newId: () => string } // domyślnie: new Date().toISOString(), crypto.randomUUID()
export type CommandResult<T> = Result<T, ValidationIssue[]>;

export interface CapitalService {
  listAssetClasses(opts?: { includeArchived?: boolean }): Promise<AssetClass[]>;
  createAssetClass(input: AssetClassInput): Promise<CommandResult<AssetClass>>;
  updateAssetClass(id: string, input: AssetClassInput): Promise<CommandResult<AssetClass>>;
  setAssetClassArchived(id: string, archived: boolean): Promise<AssetClass>;

  listHoldings(opts?: { assetClassId?: string; includeArchived?: boolean }): Promise<Holding[]>;
  createHolding(input: Omit<HoldingInput, 'currency'>): Promise<CommandResult<Holding>>;
  updateHolding(id: string, input: Omit<HoldingInput, 'currency'>): Promise<CommandResult<Holding>>;
  setHoldingArchived(id: string, archived: boolean): Promise<Holding>;
}

export function createCapitalService(db: CapitalDatabase, deps?: Partial<AppDeps>): CapitalService;
export class NotFoundError extends Error {} // id nie istnieje
```

Reguły:
- Każda komenda waliduje wejście funkcją z `domain/`; przy błędach zwraca `err(issues)` i niczego nie zapisuje. Zapisuje znormalizowaną wartość z `ok` (przycięte `name`, `note`).
- `create*`: `id = newId()`, `createdAt = updatedAt = now()`, `archived: false`, `order = (max order w obrębie: klas / pozycji danej klasy, łącznie z zarchiwizowanymi) + 1`, a dla pustej listy `0`.
- `createHolding`/`updateHolding`: `currency` zawsze `BASE_CURRENCY` (D1); `assetClassId` musi wskazywać istniejącą, niezarchiwizowaną klasę, inaczej `err([{ field: 'assetClassId', code: 'required' }])`.
- `update*`: zachowuje `id`, `createdAt`, `order`, `archived`, `importBatchId`; ustawia `updatedAt = now()`. Nieistniejące `id` → `NotFoundError`.
- `set*Archived`: zmienia tylko `archived` i `updatedAt`. Archiwizacja klasy nie zmienia jej pozycji (pozycje znikają z widoku razem z klasą i wracają po przywróceniu).

### `src/app/CapitalProvider.tsx` i hooki

```tsx
export type AppStatus = { state: 'loading' } | { state: 'ready' } | { state: 'error'; reason: 'storageUnavailable' | 'unknown' };
export function CapitalProvider(props: { children: ReactNode; dbName?: string; deps?: Partial<AppDeps> }): JSX.Element;
export function useAppStatus(): AppStatus;
export function useCapitalService(): CapitalService;            // rzuca, gdy status ≠ ready
export function useAssetClasses(opts?: { includeArchived?: boolean }): AssetClass[] | undefined; // undefined = ładowanie
export function useHoldings(opts?: { assetClassId?: string; includeArchived?: boolean }): Holding[] | undefined;
```

- Provider przy montowaniu: `openCapitalDb({ name: dbName })` → `ensureSeeded(db, deps)` → `ready`. `StorageUnavailableError` → `error/storageUnavailable`; inny wyjątek → `error/unknown`. Zamyka bazę przy odmontowaniu. Odporny na podwójny efekt w `StrictMode` (jedno otwarcie lub poprawne zamknięcie pierwszego).
- Odświeżanie: serwis zwracany przez `useCapitalService` po każdej udanej komendzie podbija wewnętrzny licznik wersji; hooki `use*` ponownie czytają dane przy zmianie licznika. Bez zewnętrznych bibliotek stanu.
- `src/app/index.ts` eksportuje wyłącznie API z tej sekcji.

### UI (`src/ui/`)

- `App.tsx`: owija treść w `CapitalProvider` (prop `dbName` przekazywany dalej tylko w testach); nagłówek `<h1>Capital</h1>` zostaje. Stan `loading` → „Wczytywanie…”, `error/storageUnavailable` → komunikat, że przeglądarka nie pozwala zapisywać danych lokalnie (np. tryb prywatny), `error/unknown` → ogólny komunikat z sugestią przeładowania.
- `ClassesScreen.tsx`: lista aktywnych klas wg `order`. Każda klasa: kolorowy znacznik, nazwa, przyciski „Edytuj” i „Archiwizuj”, lista jej aktywnych pozycji (nazwa, notatka, „Edytuj”, „Archiwizuj”) i formularz „Dodaj pozycję”. Nad listą formularz „Dodaj klasę” (nazwa + `<input type="color">`, domyślny kolor `#64748b`).
- Edycja inline w miejscu elementu: te same pola co przy dodawaniu, przyciski „Zapisz” i „Anuluj”; Escape anuluje.
- Przełącznik „Pokaż zarchiwizowane”: pokazuje zarchiwizowane klasy i pozycje w osobnej sekcji z przyciskiem „Przywróć”.
- Błędy walidacji pod polem, powiązane `aria-describedby`; teksty błędów mapowane z `ValidationCode` w `src/ui/texts.ts`. Formularz po sukcesie czyści się i zwraca fokus do pola nazwy.
- Bez okien `alert/confirm`; archiwizacja jest odwracalna przez „Przywróć”, więc nie wymaga potwierdzenia.
- Każde pole ma `<label>`; przyciski mają nazwy dostępne zawierające nazwę elementu (np. `aria-label="Archiwizuj klasę Akcje"`).
- Wszystkie teksty UI w `src/ui/texts.ts` (D7). Style w jednym `src/ui/styles.css` importowanym w `main.tsx`; bez bibliotek UI.

## Pliki

Tworzone lub zmieniane (pełna lista; poza nią nic nie zmieniasz):

```
package.json, package-lock.json   (+ @testing-library/user-event w devDependencies)
src/app/index.ts
src/app/capitalService.ts          + capitalService.test.ts
src/app/CapitalProvider.tsx        + CapitalProvider.test.tsx
src/ui/App.tsx                     + App.test.tsx (aktualizacja)
src/ui/ClassesScreen.tsx           + ClassesScreen.test.tsx
src/ui/texts.ts
src/ui/styles.css
src/main.tsx                       (import styles.css)
```

Podział `ClassesScreen` na mniejsze komponenty w `src/ui/` (np. `AssetClassItem.tsx`, `HoldingForm.tsx`) jest dozwolony; wypisz je w raporcie.

## Ograniczenia

- Bez nowych zależności produkcyjnych. Jedyna nowa zależność dev: `@testing-library/user-event` (aktualna 14.x).
- `src/ui/**` importuje tylko `react`, `src/app/**` i `src/domain/**` (typy, `formatMoney` itp.).
- `now`/`newId` tylko w `app/` jako domyślne `AppDeps`; testy wstrzykują deterministyczne wartości.
- Każdy test na osobnej bazie (unikalny `dbName`), z zamknięciem po teście.
- TDD: najpierw czerwone testy serwisu, potem providera, potem UI.

## Kryteria akceptacji

1. `npm ci && npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → kod 0; `ci.yml` zielone na SHA z pakietu.
2. Testy z tabeli niżej istnieją i są zielone.
3. Ręcznie na `npm run preview`: pierwsze otwarcie pokazuje 4 domyślne klasy; dodanie klasy i pozycji, edycja, archiwizacja i przywrócenie działają; dane są po przeładowaniu. Dowód: opis w raporcie.

| Plik testu | Przypadek | Oczekiwane |
| ---------- | --------- | ---------- |
| `capitalService.test.ts` | `createAssetClass({ name: ' ETF ', color: '#123456' })` po seedzie | `ok`; zapisane `name: 'ETF'`, `order: 4`, `archived: false`, `createdAt === updatedAt === now()` |
|  | `createAssetClass({ name: '', color: 'x' })` | `err` z `required` i `invalidColor`; liczba klas bez zmian |
|  | `updateAssetClass` istniejącej klasy | nowa nazwa i kolor; `id`, `createdAt`, `order` bez zmian; `updatedAt` nowy |
|  | `updateAssetClass('nie-ma', …)` | `NotFoundError` |
|  | `setAssetClassArchived(id, true)` a potem `listAssetClasses()` | klasy brak; jest z `includeArchived: true`; pozycje klasy bez zmian |
|  | `createHolding` w klasie bez pozycji, potem drugi | `order` 0, potem 1; `currency: 'PLN'` |
|  | `createHolding` z `assetClassId` zarchiwizowanej lub nieistniejącej klasy | `err([{ field: 'assetClassId', code: 'required' }])`, nic nie zapisane |
|  | `createHolding` z `note: '  '` | zapisane `note` = `undefined` |
|  | `setHoldingArchived(id, true)` | pozycja znika z `listHoldings()`, jest z `includeArchived: true` |
| `CapitalProvider.test.tsx` | render z nową bazą | status `loading` → `ready`; `useAssetClasses()` zwraca 4 domyślne klasy |
|  | `openCapitalDb` odrzuca `StorageUnavailableError` (mock modułu) | status `error/storageUnavailable` |
|  | komenda przez `useCapitalService()` | komponent z `useAssetClasses()` re-renderuje się z nową klasą bez przeładowania |
|  | render w `StrictMode` | 4 klasy (nie 8), brak błędów w konsoli |
| `ClassesScreen.test.tsx` (Testing Library, `userEvent`) | start | widać nagłówki 4 klas: Akcje, Obligacje, Krypto, Gotówka |
|  | dodanie klasy „ETF” | klasa pojawia się na liście; pole nazwy puste i ma fokus |
|  | dodanie klasy z pustą nazwą | komunikat błędu pod polem powiązany `aria-describedby`; liczba klas bez zmian |
|  | edycja „Krypto” → „Kryptowaluty” i Zapisz | nowa nazwa na liście |
|  | edycja i Escape | stara nazwa, formularz edycji zamknięty |
|  | dodanie pozycji „Konto oszczędnościowe” w „Gotówka” | pozycja widoczna pod „Gotówka” |
|  | „Archiwizuj klasę Akcje” | klasa znika; po „Pokaż zarchiwizowane” jest w sekcji archiwum z „Przywróć” |
|  | „Przywróć” | klasa wraca na listę aktywnych |
|  | ponowny render z tą samą bazą | dane z poprzednich kroków nadal są (trwałość) |
| `App.test.tsx` | render | `<h1>Capital</h1>`, a po załadowaniu lista klas |

## Review Focus

- Czy `ui/` nie sięga do `storage/` także pośrednio (np. typ `CapitalDatabase` w propsach komponentów).
- Czy odświeżanie po komendzie nie powoduje wyścigu (starsze zapytanie nadpisuje nowszy wynik po szybkich kliknięciach).
- Czy provider zamyka bazę przy odmontowaniu i w `StrictMode` nie zostawia drugiego otwartego połączenia (blokowałoby to przyszłe migracje).
- Dostępność: etykiety pól, nazwy przycisków z nazwą elementu, fokus po dodaniu i po anulowaniu edycji.
