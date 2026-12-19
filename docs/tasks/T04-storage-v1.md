# T04 — Storage v1: IndexedDB, migracje, repozytoria, seed

## Status

`approved` · zaakceptowane przez Człowieka 2026-12-19 · bez osobnego planu: przypadki testowe są w tej specyfikacji.

## Cel

Warstwa `src/storage/` zapisuje i odczytuje dane Etapu 1 w IndexedDB (schemat v1 z `PLAN.md` §4), ma mechanizm migracji gotowy na v2/v3 i przy pierwszym uruchomieniu atomowo tworzy ustawienia oraz 4 domyślne klasy.

## Kontekst

- [`PLAN.md`](../../PLAN.md): §4 „Model danych” (Etap 1, zasady wspólne), §6 (brak IndexedDB, prywatny tryb), §8 D0b, D1, D3, D9.
- [`T03-capital-domain.md`](T03-capital-domain.md): typy `AssetClass`, `Holding`, `Valuation`, `DEFAULT_ASSET_CLASSES`, `BASE_CURRENCY` są na `main` w `src/domain/`.
- [`AGENTS.md`](../../AGENTS.md): `storage/` zależy tylko od `domain/` i `idb`; testy storage na `fake-indexeddb`.
- Konsumenci: T05–T07 przez warstwę `app/` (jeszcze jej nie ma), T08 (backup: odczyt i zapis wszystkich store'ów w jednej transakcji).

## Kontrakty

Publiczne API przez `src/storage/index.ts`. Rekordy zapisywane są dokładnie w kształcie typów z `src/domain/` (bez dodatkowych pól).

### `src/domain/shared/settings.ts` (mały dodatek do domeny)

```ts
export interface AppSettings { id: 'app'; baseCurrency: CurrencyCode; locale: string; schemaVersion: number }
export const DEFAULT_LOCALE: string; // 'pl-PL'
```

Eksport przez `src/domain/index.ts`.

### `src/storage/db.ts`

```ts
import type { DBSchema, IDBPDatabase } from 'idb';
export const DB_NAME = 'capital';
export const SCHEMA_VERSION = 1;
export interface CapitalDB extends DBSchema {
  settings:     { key: 'app';  value: AppSettings };
  assetClasses: { key: string; value: AssetClass; indexes: { 'by-order': number } };
  holdings:     { key: string; value: Holding;    indexes: { 'by-assetClass': string } };
  valuations:   { key: string; value: Valuation;  indexes: { 'by-holding': string; 'by-holding-date': [string, string] } };
}
export type CapitalDatabase = IDBPDatabase<CapitalDB>;
export class StorageUnavailableError extends Error {} // brak IndexedDB albo odmowa otwarcia
export function openCapitalDb(options?: { name?: string }): Promise<CapitalDatabase>;
```

- `keyPath`: `settings` → `id`; pozostałe → `id`.
- `openCapitalDb`: gdy `globalThis.indexedDB` nie istnieje albo `openDB` odrzuci (np. tryb prywatny) → `StorageUnavailableError` z oryginalnym błędem w `cause`. Callback `blocking` zamyka połączenie (inna karta podnosi wersję schematu). Domyślna nazwa `DB_NAME`; `name` tylko dla testów.

### `src/storage/migrations.ts`

```ts
export type Migration = (db: IDBPDatabase<CapitalDB>, tx: IDBPTransaction<CapitalDB, StoreNames<CapitalDB>[], 'versionchange'>) => void;
export const MIGRATIONS: readonly Migration[]; // indeks 0 = migracja do wersji 1
export function runMigrations(db, oldVersion: number, newVersion: number, tx): void; // wykonuje MIGRATIONS[oldVersion .. newVersion-1] po kolei
```

Migracja v1 tworzy 4 store'y i indeksy z `CapitalDB`. `MIGRATIONS.length === SCHEMA_VERSION` (pilnuje test).

### `src/storage/repositories.ts`

Funkcje przyjmują `db` jako pierwszy argument (bez klas i singletonów):

```ts
export function getSettings(db): Promise<AppSettings | undefined>;
export function putSettings(db, settings: AppSettings): Promise<void>;

export function listAssetClasses(db, opts?: { includeArchived?: boolean }): Promise<AssetClass[]>; // wg `order`, potem `name`
export function getAssetClass(db, id: string): Promise<AssetClass | undefined>;
export function putAssetClass(db, record: AssetClass): Promise<void>; // upsert

export function listHoldings(db, opts?: { assetClassId?: string; includeArchived?: boolean }): Promise<Holding[]>; // wg `order`, potem `name`
export function getHolding(db, id: string): Promise<Holding | undefined>;
export function putHolding(db, record: Holding): Promise<void>;

export function listValuations(db, opts?: { holdingId?: string }): Promise<Valuation[]>; // wg `date` rosnąco, potem `createdAt`
export function putValuation(db, record: Valuation): Promise<void>;
export function deleteValuation(db, id: string): Promise<void>; // jedyne twarde usuwanie (poprawka pomyłki); klasy i pozycje tylko archived
```

- Storage nie waliduje reguł biznesowych (robi to `app/` przez `domain/`), ale `put*` odrzuca rekord bez niepustego `id` (`TypeError`), żeby nie zapisać śmieci pod kluczem `undefined`.
- `putHolding` nie sprawdza istnienia klasy (spójność to odpowiedzialność `app/`); `listHoldings({ assetClassId })` używa indeksu `by-assetClass`, `listValuations({ holdingId })` indeksu `by-holding-date`.

### `src/storage/seed.ts`

```ts
export interface SeedDeps { now: () => string; newId: () => string } // ISO datetime, UUID
export function ensureSeeded(db: CapitalDatabase, deps: SeedDeps): Promise<boolean>;
```

- Jedna transakcja `readwrite` na `settings` + `assetClasses`. Gdy `settings['app']` nie istnieje: zapisuje `{ id: 'app', baseCurrency: BASE_CURRENCY, locale: DEFAULT_LOCALE, schemaVersion: SCHEMA_VERSION }` i 4 klasy z `DEFAULT_ASSET_CLASSES` (`id` z `newId()`, `createdAt` = `updatedAt` = `now()`, `archived: false`), zwraca `true`. W przeciwnym razie nic nie zmienia i zwraca `false`.
- Seed nie odtwarza klas, które użytkownik zarchiwizował lub zmienił (D9): decyduje wyłącznie obecność `settings`.

## Pliki

Tworzone lub zmieniane (pełna lista; poza nią nic nie zmieniasz):

```
package.json, package-lock.json        (+ idb w dependencies, + fake-indexeddb w devDependencies)
src/domain/shared/settings.ts
src/domain/index.ts                     (+ eksport AppSettings, DEFAULT_LOCALE)
src/storage/index.ts
src/storage/db.ts                       + db.test.ts
src/storage/migrations.ts
src/storage/repositories.ts             + repositories.test.ts
src/storage/seed.ts                     + seed.test.ts
src/storage/test-utils.ts               (helper: unikalna nazwa bazy na test, otwarcie i zamknięcie)
```

## Ograniczenia

- `idb` (aktualna 8.x) jako jedyna nowa zależność produkcyjna; `fake-indexeddb` (aktualna 6.x) tylko w testach, przez `import 'fake-indexeddb/auto'` w plikach testów storage.
- Każdy test na osobnej bazie (unikalna nazwa) i zamyka połączenie po teście; żadnego współdzielonego stanu między testami.
- Bez Reacta, bez `app/`, bez `ui/`; `src/storage/**` importuje tylko `idb` i `src/domain/**` (pilnuje lint).
- Zegar i id wyłącznie przez `SeedDeps` (bez `Date.now()` i `crypto.randomUUID()` w `src/storage/**` poza testami).
- Bez backupu JSON (T08) i bez `navigator.storage.persist()` (T09).
- TDD: czerwone testy przed implementacją.

## Kryteria akceptacji

1. `npm ci && npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → kod 0; `ci.yml` zielone na SHA z pakietu.
2. Testy z tabeli niżej istnieją i są zielone (środowisko `node`).
3. `grep -rnE "Date\.now|randomUUID" src/storage --include=*.ts --exclude=*.test.ts --exclude=test-utils.ts` → brak wyników.

| Plik testu | Przypadek | Oczekiwane |
| ---------- | --------- | ---------- |
| `db.test.ts` | `openCapitalDb({ name })` na świeżej bazie | `db.version === 1`; `objectStoreNames` = `assetClasses, holdings, settings, valuations` |
|  | indeksy | `assetClasses`: `by-order`; `holdings`: `by-assetClass`; `valuations`: `by-holding`, `by-holding-date` |
|  | `MIGRATIONS.length` | `=== SCHEMA_VERSION` |
|  | ponowne otwarcie tej samej bazy | dane zapisane wcześniej nadal są; brak ponownej migracji |
|  | `globalThis.indexedDB` tymczasowo `undefined` | `openCapitalDb` odrzuca `StorageUnavailableError` |
| `repositories.test.ts` | `putAssetClass` ×3 z `order` 2, 0, 1 → `listAssetClasses` | kolejność wg `order` |
|  | klasa `archived: true` | pominięta domyślnie, obecna z `includeArchived: true` |
|  | `putAssetClass` istniejącego `id` ze zmienioną nazwą | upsert: jedna klasa, nowa nazwa |
|  | `listHoldings({ assetClassId: 'A' })` przy pozycjach w A i B | tylko pozycje z A, wg `order` |
|  | `listValuations({ holdingId })` z datami 2026-12-01, 2026-11-01, 2026-12-01 (różny `createdAt`) | rosnąco po `date`, remis po `createdAt` |
|  | `deleteValuation` | rekord znika, inne zostają |
|  | `putValuation` z `amountMinor: -500` | zapis i odczyt bez zmian (D6) |
|  | `put*` z `id: ''` | `TypeError`, nic nie zapisane |
|  | round-trip każdego typu | odczytany rekord `toEqual` zapisany (bez dodatkowych pól) |
| `seed.test.ts` | `ensureSeeded` na pustej bazie | `true`; ustawienia `{ id: 'app', baseCurrency: 'PLN', locale: 'pl-PL', schemaVersion: 1 }`; 4 klasy `Akcje, Obligacje, Krypto, Gotówka`, `order` 0–3, `archived: false`, `id` i znaczniki czasu z `deps` |
|  | drugie wywołanie | `false`; nadal 4 klasy |
|  | użytkownik archiwizuje „Krypto”, potem `ensureSeeded` | `false`; „Krypto” nadal `archived: true`, brak nowej klasy |
|  | dwa równoległe `ensureSeeded` (`Promise.all`) na tej samej bazie | dokładnie jedno `true`; dokładnie 4 klasy |
|  | `newId` rzuca w trakcie seeda | brak ustawień i brak klas w bazie (transakcja wycofana) |

## Review Focus

- Atomowość seeda: ustawienia i klasy w jednej transakcji, brak częściowego stanu po błędzie i przy dwóch kartach.
- Czy migracje są uruchamiane od `oldVersion` (nie zawsze od 0), żeby v2 nie odtwarzało store'ów v1.
- Czy żaden `await` na obcej obietnicy nie wypada w środku transakcji `idb` (auto-commit IndexedDB), zwłaszcza w `ensureSeeded`.
- Czy rekordy nie dostają dodatkowych pól (np. pomocniczych kluczy indeksów), co zepsułoby round-trip backupu w T08.
