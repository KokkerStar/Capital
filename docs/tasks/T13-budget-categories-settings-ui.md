# T13 — UI budżetu: kategorie i ustawienia

## Status

`proposed` · czeka na akceptację Człowieka (razem z decyzją D17 w [`PLAN.md`](../../PLAN.md) §8) · plan zostanie dopisany po akceptacji

## Cel

Użytkownik otwiera nową zakładkę „Budżet” i zarządza kategoriami trzech rodzajów (wpływy, wydatki, oszczędności). Może je dodać, zmienić nazwę, zmienić kolejność, zarchiwizować i przywrócić. Ustawia też parametry budżetu z arkusza: rok startowy, przesunięcie późnych wpływów i tryb stopy oszczędności. Plan i transakcje przyjdą w T14 i T15.

## Kontekst

- [`PLAN.md`](../../PLAN.md): §4 Etap 2, §5 (zakładka Settings, reguła 4), §8 D14, D16, **D17 (proponowana w tym PR)**.
- Na `main`:
  - `src/domain/budget/` (typy, `defaultBudgetSettings`, `validateBudgetCategory`, `validateBudgetSettings`);
  - `src/storage/` v2 z T12 (repozytoria `listBudgetCategories`, `putBudgetCategory`, `getSettings`/`putSettings`);
  - `src/app/capitalService.ts` (wzorzec `CommandResult`, `nextOrder`, `NotFoundError`) oraz `CapitalProvider.tsx` (hooki odświeżane licznikiem `version`);
  - `src/ui/ClassesScreen.tsx`, `ArchivedSection.tsx` jako wzorzec list, formularzy i archiwum.
- Nazwy kategorii z `Budget Plan.xlsx` są prywatne: w kodzie, tekstach i testach tylko nazwy syntetyczne („Wpływ A”, „Wydatek B”, „Oszczędność C”). Brak domyślnych kategorii (D16).

## Kontrakty

### Domena

`src/domain/budget/validation.ts`: `BudgetValidationCode` dostaje `'duplicateName'`. Nowa czysta funkcja:

```ts
/** true, gdy wśród `existing` (ten sam rodzaj, niearchiwalne, inne id) jest nazwa równa `name` po trim, bez rozróżniania wielkości liter (locale pl-PL). */
export function isDuplicateCategoryName(
  name: string,
  kind: BudgetKind,
  existing: readonly Pick<BudgetCategory, 'id' | 'kind' | 'name' | 'archived'>[],
  excludeId?: string,
): boolean;
```

### Storage

`src/storage/repositories.ts`: `putBudgetCategories(db, records: BudgetCategory[]): Promise<void>` zapisuje wszystkie w jednej transakcji (do zamiany kolejności).

### App

`src/app/capitalService.ts`, nowe metody `CapitalService`:

```ts
export type BudgetCommandResult<T> = Result<T, BudgetValidationIssue[]>;

listBudgetCategories(opts?: { includeArchived?: boolean }): Promise<BudgetCategory[]>;
createBudgetCategory(input: BudgetCategoryInput): Promise<BudgetCommandResult<BudgetCategory>>;
renameBudgetCategory(id: string, name: string): Promise<BudgetCommandResult<BudgetCategory>>;
setBudgetCategoryArchived(id: string, archived: boolean): Promise<BudgetCommandResult<BudgetCategory>>;
moveBudgetCategory(id: string, direction: 'up' | 'down'): Promise<void>;
getBudgetSettings(): Promise<BudgetSettings>;
updateBudgetSettings(input: BudgetSettings): Promise<BudgetCommandResult<BudgetSettings>>;
```

Reguły:

- `createBudgetCategory`: walidacja `validateBudgetCategory`, potem `duplicateName` na polu `name`. `order` = największy `order` w tym rodzaju (z archiwalnymi) + 1, a dla pustego rodzaju 0. `archived: false`, `createdAt = updatedAt = now()`.
- `renameBudgetCategory`: nie zmienia `kind` (D17); `duplicateName` z pominięciem własnego `id`; podbija `updatedAt`. Brak rekordu → `NotFoundError`.
- `setBudgetCategoryArchived(id, false)`: przywrócenie z nazwą zajętą przez aktywną kategorię tego rodzaju zwraca `err([{ field: 'name', code: 'duplicateName' }])` i nic nie zapisuje.
- `moveBudgetCategory`: zamienia `order` z sąsiadem wśród **niearchiwalnych** kategorii tego rodzaju (kolejność jak w `listBudgetCategories`), zapis przez `putBudgetCategories`. Na krawędzi nic nie robi.
- `getBudgetSettings`: `settings.budget ?? defaultBudgetSettings(today())`.
- `updateBudgetSettings`: `validateBudgetSettings`, potem `putSettings({ ...settings, budget })`.
- Każda udana zmiana podbija `version` w `CapitalProvider`, tak jak dziś.

`src/app/CapitalProvider.tsx` + `index.ts`: hooki `useBudgetCategories(opts?)` i `useBudgetSettings()` w stylu `useAssetClasses` (stan `loading` / `ready` / `error`).

### UI

- `App.tsx`: czwarta pozycja nawigacji „Budżet” (`view: 'budget'`), między „Klasy i pozycje” a „Kopia zapasowa”.
- `BudgetScreen.tsx`: nagłówek h2 „Budżet” i zakładki „Kategorie” / „Ustawienia” (przyciski z `aria-pressed`; domyślnie „Kategorie”).
- `BudgetCategoriesSection.tsx`: trzy sekcje h3 „Wpływy”, „Wydatki”, „Oszczędności”. Każda zawiera:
  - listę kategorii z przyciskami „Zmień nazwę”, „W górę”, „W dół”, „Archiwizuj” (etykiety dostępności z nazwą, np. „W górę: Wydatek B”; „W górę” nieaktywne dla pierwszej, „W dół” dla ostatniej);
  - formularz dodawania z polem „Nowa kategoria” i przyciskiem „Dodaj”;
  - pusty stan „Brak kategorii w tej grupie.”.

  Pod sekcjami jest zwijana lista „Zarchiwizowane” z przyciskiem „Przywróć”. Komunikaty błędów pól idą przez `texts.ts`: „Podaj nazwę.”, „Nazwa może mieć najwyżej 60 znaków.”, „Taka kategoria już istnieje w tej grupie.”.
- `BudgetSettingsForm.tsx` ma te pola:
  - „Rok startowy” (liczba);
  - pole wyboru „Przesuwaj późne wpływy na następny miesiąc”;
  - „Od dnia miesiąca” (1–31, wyłączone, gdy przesunięcie jest wyłączone; wartość zostaje zachowana);
  - radio „Stopa oszczędności”: „Odłożone ÷ wpływy” (`allocated`) albo „(Wpływy − wydatki) ÷ wpływy” (`notSpent`).

  Pod polami jest przycisk „Zapisz”. Po zapisie pojawia się komunikat „Zapisano ustawienia budżetu.” (`role="status"`). Błąd zakresu przy polu brzmi „Wartość poza zakresem.”.

## Pliki

```
PLAN.md                                        (tylko D17: proponowana → zatwierdzona, jeśli Człowiek zaakceptuje)
src/domain/budget/validation.ts                + validation.test.ts
src/domain/index.ts
src/storage/repositories.ts                    + repositories.test.ts
src/storage/index.ts
src/app/capitalService.ts                      + capitalService.test.ts
src/app/CapitalProvider.tsx                    + CapitalProvider.test.tsx
src/app/index.ts
src/ui/App.tsx                                 + App.test.tsx
src/ui/BudgetScreen.tsx                        (nowy)
src/ui/BudgetCategoriesSection.tsx             (nowy)
src/ui/BudgetSettingsForm.tsx                  (nowy)
src/ui/BudgetScreen.test.tsx                   (nowy)
src/ui/texts.ts
src/ui/styles.css
```

## Ograniczenia

- Bez nowych zależności. Granice warstw bez zmian: `ui/` nie importuje `storage/`.
- Bez zmian schematu bazy i formatu kopii (to już jest w T12).
- Bez usuwania kategorii na stałe (tylko archiwum, D16).
- Teksty po polsku, w `texts.ts`; liczebniki przez `pluralPl`, jeśli potrzebne.
- Układ działa na 360 px szerokości: przyciski listy zawijają się, nie wychodzą poza ekran.
- TDD: domena → storage → app → UI.

## Kryteria akceptacji

1. `npm ci && npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → kod 0; `ci.yml` zielone na SHA z pakietu.
2. Testy z tabeli niżej istnieją i są zielone. Dotychczasowe testy przechodzą; zmieniane są tylko tam, gdzie nawigacja ma teraz 4 pozycje.
3. Na `npm run preview` (360 px i desktop) wykonaj scenariusz:
   1. Dodaj „Wpływ A”, „Wydatek B”, „Wydatek C”.
   2. Przesuń „Wydatek C” w górę.
   3. Zarchiwizuj „Wydatek B”, a potem go przywróć.
   4. Zmień ustawienia (przesunięcie od 25. dnia, tryb `notSpent`) i odśwież stronę.

   Oczekiwane: kolejność i ustawienia zostają, a kopia zapasowa pokazuje „budżet: 3 kategorie, 0 wpisów planu, 0 transakcji”. Dowód: opis i zrzut 360 px w raporcie.

| Plik testu | Przypadek | Oczekiwane |
| ---------- | --------- | ---------- |
| `validation.test.ts` | `isDuplicateCategoryName(' wydatek b ', 'expense', [{ name: 'Wydatek B', kind: 'expense', archived: false }])` | `true` |
|  | ta sama nazwa w innym rodzaju / zarchiwizowana / z `excludeId` własnego rekordu | `false` |
| `repositories.test.ts` | `putBudgetCategories` dwóch rekordów | oba zapisane; jeden z pustym `id` → odrzucenie i żaden nie zapisany |
| `capitalService.test.ts` | `createBudgetCategory` ×2 w `expense`, 1 w `income` | `order` 0, 1 w `expense`; 0 w `income` |
|  | duplikat nazwy w rodzaju (inna wielkość liter) | `err` `duplicateName` na `name`; w bazie bez zmian |
|  | ta sama nazwa w innym rodzaju | `ok` |
|  | `renameBudgetCategory` | nowa nazwa, ten sam `kind`, `createdAt`; nowy `updatedAt`; nieistniejące `id` → `NotFoundError` |
|  | przywrócenie kategorii, której nazwę zajęła nowa aktywna | `err` `duplicateName`; nadal `archived: true` |
|  | `moveBudgetCategory` środkowej w górę i ostatniej w dół | zamiana `order` z sąsiadem; na krawędzi bez zmian; archiwalne pomijane |
|  | `getBudgetSettings` bez `settings.budget` (`today` = `2027-03-05`) | `budgetStartYear: 2027`, przesunięcie wyłączone od 25, `allocated` |
|  | `updateBudgetSettings` poprawne → `getBudgetSettings` | zapisane wartości; `fromDay: 0` → `err` `outOfRange` i brak zapisu |
| `CapitalProvider.test.tsx` | `useBudgetCategories` po `createBudgetCategory` | lista zawiera nową kategorię (odświeżenie przez `version`) |
| `BudgetScreen.test.tsx` | nawigacja „Budżet” | h2 „Budżet”, zakładka „Kategorie” aktywna, 3 sekcje h3 z pustym stanem |
|  | dodanie „Wydatek B” w sekcji „Wydatki” | pozycja w sekcji „Wydatki”, pole wyczyszczone |
|  | dodanie pustej nazwy / duplikatu | „Podaj nazwę.” / „Taka kategoria już istnieje w tej grupie.” przy polu |
|  | zmiana nazwy przez „Zmień nazwę” | nowa nazwa na liście |
|  | „W górę” na drugiej pozycji | kolejność zamieniona; „W górę” pierwszej nieaktywne |
|  | „Archiwizuj” → „Zarchiwizowane” → „Przywróć” | kategoria znika z sekcji, pojawia się w archiwum, wraca |
|  | zakładka „Ustawienia”: wartości domyślne z `today` | rok z `today`, pole wyboru odznaczone, „Od dnia” wyłączone z wartością 25, `allocated` zaznaczone |
|  | zmiana i „Zapisz”, ponowne zamontowanie | „Zapisano ustawienia budżetu.”; po ponownym renderze te same wartości |
|  | rok 1999 | „Wartość poza zakresem.” przy roku; nic nie zapisane |
| `App.test.tsx` | nawigacja | 4 przyciski w kolejności Pulpit, Klasy i pozycje, Budżet, Kopia zapasowa |

## Review Focus

- Niezmienny `kind` i unikalność nazw w rodzaju (także przy przywracaniu).
- Zamiana kolejności w jednej transakcji, archiwalne poza sąsiedztwem.
- Ustawienia: wartości domyślne bez zapisu, zapis dopiero na „Zapisz”.
- Dostępność: etykiety przycisków z nazwą kategorii, `aria-pressed` zakładek, komunikaty przy polach.
- Brak nazw z prywatnego arkusza w kodzie i testach.
