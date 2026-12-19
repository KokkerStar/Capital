# T09 — Domknięcie MVP: błędy, dostępność, trwałość danych, wydanie `v0.1.0`

## Status

`approved` · zaakceptowane przez Człowieka 2026-12-20 (razem z D13) · plan: [`T09-mvp-hardening.plan.md`](T09-mvp-hardening.plan.md)

## Cel

Etap 1 jest gotowy do codziennego używania. Każdy błąd zapisu i odczytu kończy się czytelnym komunikatem, a nie ciszą ani wiecznym „Wczytywanie…”. Ekrany mają poprawną strukturę nagłówków i polską odmianę liczebników. Użytkownik może poprosić przeglądarkę o trwałe przechowywanie danych. Główna paczka JS mieści się poniżej 500 kB. Zadanie kończy wydanie `v0.1.0`.

## Kontekst

- [`PLAN.md`](../../PLAN.md): §6 (brak IndexedDB, utrata danych, `navigator.storage.persist()`), §7 T09, §8 D7, D10, **D13**.
- Zebrane uwagi z review, które zamyka to zadanie:

| Źródło | Uwaga | Punkt niżej |
| ------ | ----- | ----------- |
| T04 (PR #10) | `blocking` zamyka bazę bez komunikatu | A2 |
| T05 (PR #12) | brak `try/catch` przy edycji, archiwizacji i przywracaniu (wyjątek = brak komunikatu) | A1 |
| T05 (PR #12) | `useAssetClasses`/`useHoldings` przez chwilę zwracają poprzednią listę po zmianie opcji | A4 |
| T06 (PR #14) | każdy `HoldingItem` pobiera wyceny osobno | B1 |
| T07 (PR #16) | `React.lazy` dla wykresu (paczka 599 kB) | B2 |
| T07 (PR #16) | `DashboardScreen` pobiera pozycje tylko po nazwy pozycji bez wyceny | B3 |
| T07 (PR #16) | nagłówki klas to `h2` obok tytułu ekranu `h2` | C1 |
| T08 (PR #18) | data w podglądzie kopii w UTC (koło północy inna niż w nazwie pliku) | C2 |
| T08 (PR #18) | „1 pozycji”, „2 wycen” | C3 |

- Poza zakresem: `getValuation` i pełne skanowanie przy edycji wyceny (wydajność wystarczy do MVP), aktualizacja wersji akcji GitHub Actions (osobny mały PR), przypomnienia o kopii z zapisem daty ostatniej kopii (wymaga zmiany modelu; Etap 2).

## Kontrakty i zmiany

### A. Błędy i odporność

**A1. Wyjątki komend w UI.** `AssetClassItem.tsx`, `HoldingItem.tsx`, `ArchivedSection.tsx`: każde wywołanie serwisu (zapis edycji, archiwizacja, przywrócenie, zmiana kolejności, jeśli jest) w `try/catch`. Wyjątek → komunikat `role="alert"` `texts.commandError` przy tym elemencie; formularz edycji zostaje otwarty z wpisanymi danymi. Bez nieobsłużonych obietnic.

**A2. Nowsza wersja w innej karcie.** `src/storage/db.ts`:

```ts
export async function openCapitalDb(options?: { name?: string; onBlocking?: () => void }): Promise<CapitalDatabase>;
```

`blocking` zamyka bazę jak dziś, a potem woła `onBlocking`. `CapitalProvider` przekazuje callback, który ustawia `status = { state: 'error', reason: 'outdated' }`. `AppStatus['reason']` dostaje wartość `'outdated'`. UI: „Capital otwarto w nowszej wersji w innej karcie. Odśwież stronę, żeby dalej pracować.” (`role="alert"`, zamiast bieżącego ekranu).

**A3. Błąd ładowania pulpitu.**

```ts
export type SnapshotState =
  | { state: 'loading' }
  | { state: 'ready'; snapshot: PortfolioSnapshot }
  | { state: 'error' };
export function usePortfolioSnapshot(): SnapshotState; // zmiana kontraktu z T07
```

Wyjątek pobrania → `{ state: 'error' }` (bez `console.error`). `DashboardScreen` pokazuje `role="alert"` `texts.unknownError`.

**A4. Hooki list.** `useAssetClasses` i `useHoldings` zachowują się jak `useValuations`: przy zmianie opcji zwracają `undefined` do czasu nowego wyniku, bez listy dla poprzednich opcji pomiędzy.

### B. Wydajność i porządek

**B1. Jedno zapytanie o wyceny na ekranie klas.** `ClassesScreen` woła `useValuations()` raz i przekazuje w dół `latestByHolding: ReadonlyMap<string, Valuation>` (zbudowane przez `latestValuation`). `HoldingItem` dostaje prop `latest?: Valuation` i nie woła już `useValuations`. `ValuationsPanel` (otwarty panel) zostaje przy swoim zapytaniu `{ holdingId }`.

**B2. Leniwy wykres.** `DashboardScreen` ładuje `AllocationChart` przez `React.lazy(() => import('./AllocationChart'))` w `<Suspense>` z zastępczym blokiem 240×240 (`aria-hidden`). Recharts trafia do osobnego chunka. `AllocationChart.tsx` eksportuje komponent także jako `default`.

**B3. Nazwy pozycji bez wyceny w snapshocie.** `PortfolioSnapshot.unvaluedHoldingIds: string[]` zastępuje `unvaluedHoldings: { holdingId: string; name: string }[]` (kolejność: klasy wg `order`, pozycje wg `order`). `DashboardScreen` nie woła już `useHoldings`.

### C. Dostępność i teksty

**C1. Nagłówki.** Ekran klas: tytuł `h2` „Klasy aktywów”, nagłówki klas `h3` (także `sr-only` w trybie edycji), „Zarchiwizowane …” `h3`. Każdy ekran ma dokładnie jeden `h2`.

**C2. Data kopii lokalnie.** Podgląd importu pokazuje datę `exportedAt` w strefie urządzenia przez helper w `ui/` (np. w `BackupScreen.tsx`): `formatLocalDateTime(iso: string, timeZone?: string): string | null` = `Intl.DateTimeFormat('pl-PL', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone })` na `new Date(iso)` (format `20.12.2026`). `timeZone` domyślnie `undefined` (strefa urządzenia); testy podają `'Europe/Warsaw'`. Niepoprawna data → `null` i podgląd bez części „z dnia …”.

**C3. Liczebniki.** `src/domain/shared/plural.ts`:

```ts
export type PluralForms = { one: string; few: string; many: string };
export function pluralPl(count: number, forms: PluralForms): string; // przez Intl.PluralRules('pl-PL'); zwraca '{count} {forma}'
```

Użycie w podglądzie importu (klasa/klasy/klas, pozycja/pozycje/pozycji, wycena/wyceny/wycen) i w „…i jeszcze N problem/problemy/problemów”.

### D. Trwałość danych

**D1. Trwałe przechowywanie** (`src/app/persistence.ts`):

```ts
export type PersistenceState = 'persisted' | 'notPersisted' | 'unsupported';
export async function getPersistenceState(storage?: StorageManager): Promise<PersistenceState>; // navigator.storage.persisted()
export async function requestPersistence(storage?: StorageManager): Promise<PersistenceState>;  // navigator.storage.persist()
```

Parametr `storage` jest do testów (domyślnie `navigator.storage`, brak API → `'unsupported'`). Ekran „Kopia zapasowa”, nowa sekcja „Przechowywanie danych”:
- `persisted`: „Przeglądarka nie usunie Twoich danych automatycznie.”
- `notPersisted`: „Przeglądarka może usunąć dane, gdy zabraknie miejsca. Regularnie pobieraj kopię.” + przycisk „Chroń dane przed automatycznym usunięciem” → `requestPersistence()`; odmowa → „Przeglądarka nie zgodziła się. Pobieraj kopię regularnie.”
- `unsupported`: tylko zdanie o regularnej kopii.

`persist()` nie jest wołane automatycznie przy starcie (żadnych niespodziewanych okien przeglądarki).

### E. Wydanie `v0.1.0`

- `package.json` `version: "0.1.0"`.
- `CHANGELOG.md` (nowy) z sekcją `## 0.1.0 — 2026-12-XX` i listą funkcji Etapu 1 (klasy i pozycje, wyceny z historią, pulpit z wykresem, kopia zapasowa, PWA offline).
- `README.md`: sekcja „Funkcje (v0.1.0)” w 4–6 punktach i zdanie o danych lokalnych + kopii.
- Tag i GitHub Release robi Człowiek po merge'u (instrukcja w pakiecie przekazania Budowniczego).

## Pliki

```
src/storage/db.ts                 + db.test.ts            (A2)
src/app/CapitalProvider.tsx       + CapitalProvider.test.tsx (A2, A3, A4)
src/app/persistence.ts            + persistence.test.ts   (D1)
src/app/index.ts
src/domain/capital/portfolio.ts   + portfolio.test.ts     (B3)
src/domain/shared/plural.ts       + plural.test.ts        (C3)
src/domain/index.ts
src/ui/App.tsx                    + App.test.tsx          (A2)
src/ui/AssetClassItem.tsx  src/ui/HoldingItem.tsx  src/ui/ArchivedSection.tsx  (A1, B1, C1)
src/ui/ClassesScreen.tsx          + ClassesScreen.test.tsx (A1, B1, C1)
src/ui/ValuationsPanel.test.tsx                            (tylko dostosowanie do B1/C1)
src/ui/DashboardScreen.tsx        + DashboardScreen.test.tsx (A3, B2, B3)
src/ui/AllocationChart.tsx                                 (B2: default export)
src/ui/BackupScreen.tsx           + BackupScreen.test.tsx  (C2, C3, D1)
src/ui/texts.ts  src/ui/styles.css
package.json  package-lock.json  CHANGELOG.md  README.md    (E)
```

## Ograniczenia

- Bez nowych zależności npm.
- Granice warstw bez zmian; `navigator.storage` tylko w `src/app/persistence.ts`.
- Zmiany zachowania tylko te z listy A–E; reszta UI bez zmian wizualnych.
- TDD dla A2–A4, B1, B3, C3, D1; UI testowane przez `<App dbName>` jak dotąd.

## Kryteria akceptacji

1. `npm ci && npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → kod 0; `ci.yml` zielone na SHA z pakietu.
2. Build: brak ostrzeżenia Vite o chunku > 500 kB; Recharts w osobnym pliku `dist/assets/*.js`; precache bez ostrzeżeń. Rozmiary w raporcie.
3. `grep -rn "useValuations" src/ui/HoldingItem.tsx` i `grep -rn "useHoldings" src/ui/DashboardScreen.tsx` → brak wyników.
4. Testy z tabeli niżej istnieją i są zielone.
5. **Checklista MVP** (ręcznie na `npm run preview`, wynik w raporcie ✅/❌): instalacja PWA i start offline · dodanie klasy, pozycji, wyceny, edycja, archiwizacja, przywrócenie · pulpit (oba widoki, wartość ujemna, pozycja bez wyceny) · eksport i import kopii · druga karta po zmianie wersji bazy pokazuje komunikat A2 (można zasymulować otwarciem bazy z wyższą wersją w konsoli) · nawigacja klawiaturą po wszystkich ekranach z widocznym fokusem.

| Plik testu | Przypadek | Oczekiwane |
| ---------- | --------- | ---------- |
| `db.test.ts` | druga próba otwarcia bazy z wyższą wersją | `onBlocking` wywołane raz; pierwsze połączenie zamknięte |
| `CapitalProvider.test.tsx` | jak wyżej, przez provider | `useAppStatus()` → `{ state: 'error', reason: 'outdated' }` |
|  | `usePortfolioSnapshot` przy serwisie rzucającym w `listValuations` | `{ state: 'error' }`, brak `console.error` |
|  | zmiana `assetClassId` w `useHoldings` | najpierw `undefined`, potem nowa lista (bez starej pomiędzy) |
| `portfolio.test.ts` | dwie pozycje bez wyceny w dwóch klasach | `unvaluedHoldings` z nazwami w kolejności klas i pozycji |
| `plural.test.ts` | `pluralPl(n, pozycja)` dla 1, 2, 4, 5, 12, 22, 25, 0 | `1 pozycja`, `2 pozycje`, `4 pozycje`, `5 pozycji`, `12 pozycji`, `22 pozycje`, `25 pozycji`, `0 pozycji` |
| `persistence.test.ts` | mock `persisted()` → `true` / `false`; brak `storage` | `persisted` / `notPersisted` / `unsupported` |
|  | `requestPersistence` z `persist()` → `false` | `notPersisted` |
| `ClassesScreen.test.tsx` | serwis rzuca przy archiwizacji klasy (mock) | `role="alert"` z `texts.commandError`, klasa dalej aktywna |
|  | serwis rzuca przy zapisie edycji pozycji | alert; formularz otwarty z wpisaną nazwą |
|  | spy `listValuations` przy ekranie z 3 pozycjami | 1 wywołanie bez `holdingId` na odświeżenie |
|  | struktura nagłówków | jeden `h2` („Klasy aktywów”), klasy jako `h3` |
| `DashboardScreen.test.tsx` | błąd snapshotu | alert `texts.unknownError` zamiast „Wczytywanie…” |
|  | dane z wykresem | tabela widoczna; wykres renderowany przez `Suspense` (test czeka na `findBy…`) |
| `BackupScreen.test.tsx` | podgląd kopii z 1 klasą, 2 pozycjami, 5 wycenami | „1 klasa, 2 pozycje, 5 wycen” |
|  | `formatLocalDateTime('2026-12-19T23:30:00.000Z', 'Europe/Warsaw')`; `('nie-data')` | `'20.12.2026'`; `null` |
|  | 12 problemów | „…i jeszcze 2 problemy” |
|  | stan `notPersisted` → klik „Chroń dane…” → `persist()` `true` | „Przeglądarka nie usunie Twoich danych automatycznie.” |
| `App.test.tsx` | status `outdated` | komunikat A2, brak nawigacji ekranów |

## Review Focus

- Żadna komenda w UI nie zostawia nieobsłużonej obietnicy; komunikat przy elemencie, którego dotyczy.
- A2: zamknięcie połączenia nadal następuje (inaczej nowa karta czeka), komunikat pojawia się w starej karcie.
- B1/B2: jedno zapytanie o wyceny na ekranie klas; główny chunk < 500 kB; wykres działa offline (chunk w precache).
- Brak automatycznego `persist()` przy starcie.
