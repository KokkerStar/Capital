# T25 — Usuwanie kategorii, pozycji i klas

## Status

`done` · zaakceptowane przez Człowieka 2026-12-24 · PR #51 zmergowany 2026-12-24 · plan: [`T25-delete-items.plan.md`](T25-delete-items.plan.md). Wdrożenie po T24, bo używa `IconButton`.

## Cel

Użytkownik może usunąć kategorię budżetu, pozycję i klasę aktywów dodaną przez pomyłkę albo już niepotrzebną. Przypadkowe dotknięcie niczego nie kasuje, a element z historią trafia do archiwum zamiast zniknąć razem z danymi.

## Kontekst

- [`PLAN.md`](../../PLAN.md) §8: D0b i D16 (kategorie dziś tylko archiwizowane), D20 (powiązania), D23 (paczki importu), **D28**.
- Stan na `47282c3`: transakcje i wyceny **mają już** „Usuń” z potwierdzeniem w miejscu. T24 zamienia ten tekst na ikonę kosza. Brakuje usuwania kategorii, pozycji i klas.
- Wzorzec transakcji obejmującej kilka store'ów: `deleteImportBatch` w `src/storage/importBatches.ts`.

## Decyzje (D28)

**Zasada:** usunąć na stałe można tylko element bez historii. Sprawdzenie i usunięcie dzieją się w jednej transakcji IndexedDB.

| Element | Usuwanie zablokowane, gdy | Usuwane razem z elementem |
| ------- | ------------------------- | ------------------------- |
| Kategoria budżetu | ma transakcje | jej wpisy planu (liczba podana w potwierdzeniu) |
| Pozycja | ma wyceny albo jest powiązana z kategorią oszczędności | nic |
| Klasa | ma pozycje (także zarchiwizowane) albo jest powiązana z kategorią oszczędności | nic |
| Transakcja, wycena | nigdy (bez zmian) | nic |

**Potwierdzenie:** jeden wzorzec w całej aplikacji, czyli potwierdzenie w miejscu, jak dziś w transakcjach. Bez „Cofnij”: potwierdzenie działa bez limitu czasu i nie wymaga odtwarzania rekordów.

**Przebieg:**

1. Kosz w wierszu (ostatnia ikonka) otwiera panel pod nazwą. Otwarty może być jeden panel na ekranie.
2. Element bez historii: „Usunąć „{nazwa}”? Tej operacji nie można cofnąć.”. Dla kategorii z planem dodatkowo „Usunie też {n} wpisów planu.”. Przyciski „Potwierdź usunięcie” i „Anuluj”.
3. Element z historią: panel podaje powód i liczbę, np. „Ma 3 transakcje, więc nie można usunąć jej bez utraty historii.”. Przyciski „Archiwizuj” i „Anuluj”; w sekcji archiwum samo „Zamknij”.
4. Kosz jest też przy elementach w sekcjach „Zarchiwizowane”, na tych samych zasadach.

**Fokus:** po otwarciu panelu na „Anuluj” (albo „Zamknij”), po anulowaniu z powrotem na kosz, po usunięciu na nagłówek listy (`tabIndex={-1}`). Escape anuluje.

## Kontrakty

### Storage — `src/storage/deletions.ts` (nowy)

```ts
export type CategoryUsage = { transactions: number; planEntries: number };
export type HoldingUsage = { valuations: number; linkedCategories: number };
export type AssetClassUsage = { holdings: number; linkedCategories: number };

export type DeletionResult<U> =
  | { status: 'deleted'; usage: U }
  | { status: 'inUse'; usage: U }     // baza bez zmian
  | { status: 'notFound' };

export function getCategoryUsage(db: CapitalDatabase, id: string): Promise<CategoryUsage>;
export function getHoldingUsage(db: CapitalDatabase, id: string): Promise<HoldingUsage>;
export function getAssetClassUsage(db: CapitalDatabase, id: string): Promise<AssetClassUsage>;
export function deleteBudgetCategory(db: CapitalDatabase, id: string): Promise<DeletionResult<CategoryUsage>>;
export function deleteHolding(db: CapitalDatabase, id: string): Promise<DeletionResult<HoldingUsage>>;
export function deleteAssetClass(db: CapitalDatabase, id: string): Promise<DeletionResult<AssetClassUsage>>;
```

Powiązania liczone po `linkedHoldingId` / `linkedAssetClassId` wszystkich kategorii, także zarchiwizowanych. Błąd w trakcie wycofuje całą transakcję.

### App — `CapitalService`

Te same trzy odczyty i trzy usunięcia bez parametru `db`: `getBudgetCategoryUsage`, `getHoldingUsage`, `getAssetClassUsage`, `deleteBudgetCategory`, `deleteHolding`, `deleteAssetClass`. `CapitalProvider` odświeża dane tylko po `deleted`. Typy eksportowane z `src/app/index.ts`.

### UI — `src/ui/DeletePanel.tsx` (nowy)

```tsx
export interface DeletePanelProps {
  question: string;                 // albo powód blokady
  blocked: boolean;
  onConfirm: () => Promise<void>;
  onArchive?: () => Promise<void>;  // tylko blocked i element aktywny
  onClose: () => void;
}
```

Gdy między otwarciem panelu a potwierdzeniem element zyska historię (druga karta), `inUse` przełącza panel na wariant zablokowany. `notFound` zamyka panel i pokazuje komunikat błędu.

## Pliki

```
src/storage/deletions.ts               (nowy) + deletions.test.ts (nowy)
src/storage/index.ts
src/app/capitalService.ts              + capitalService.test.ts
src/app/CapitalProvider.tsx            + CapitalProvider.test.tsx
src/app/index.ts
src/ui/DeletePanel.tsx                 (nowy)
src/ui/BudgetCategoriesSection.tsx     + BudgetScreen.test.tsx
src/ui/HoldingItem.tsx, src/ui/AssetClassItem.tsx, src/ui/ArchivedSection.tsx, src/ui/ClassesScreen.tsx
                                       + ClassesScreen.test.tsx
src/ui/texts.ts
src/ui/styles.css
```

## Ograniczenia

- Bez zmian schematu IndexedDB (zostaje v3) i formatu kopii. Bez nowych zależności.
- Liczebniki przez `pluralPl`. Fixtures syntetyczne.
- TDD w kolejności: storage → app → UI.

## Przypadki brzegowe

| Przypadek | Oczekiwane |
| --------- | ---------- |
| Kategoria z importu, bez transakcji | usuwa się; późniejsze „Cofnij import” działa bez błędu |
| Usunięcie ostatniej kategorii albo klasy | pusty stan; domyślne klasy nie wracają po przeładowaniu |
| Usunięcie środkowej kategorii | przesuwanie w górę i w dół nadal działa |
| Nazwa usuniętej kategorii | można jej użyć ponownie |
| Kopia JSON po usunięciu | eksport i ponowny import bez błędów |
| Podwójne dotknięcie „Potwierdź usunięcie” | jedno usunięcie, przycisk nieaktywny w trakcie |
| Panel przy 360 px, nazwa 60 znaków | tekst zawinięty, oba przyciski widoczne, strona bez poziomego scrolla |

## Wpływ na testy

Dotychczasowe testy przechodzą bez zmian. Nowe:

| Plik testu | Przypadek | Oczekiwane |
| ---------- | --------- | ---------- |
| `deletions.test.ts` | kategoria bez danych / z 2 wpisami planu | `deleted`; wpisy planu usunięte, wpisy innych kategorii zostają |
|  | kategoria z transakcją i planem | `inUse` z licznikami; baza bez zmian |
|  | pozycja z wyceną / powiązana z kategorią archiwalną / wolna | `inUse` / `inUse` / `deleted` |
|  | klasa z zarchiwizowaną pozycją / powiązana / pusta | `inUse` / `inUse` / `deleted` |
|  | nieznane `id` | `notFound` |
|  | błąd w trakcie usuwania | kategoria i plan nietknięte |
|  | usunięta kategoria z paczki, potem `deleteImportBatch` | paczka usunięta bez błędu |
| `capitalService.test.ts` | usunięcie, potem nowa kategoria o tej samej nazwie | `ok` |
|  | eksport po usunięciu | `previewImport` zwraca `ok` |
| `CapitalProvider.test.tsx` | `deleted` / `inUse` | lista odświeżona / bez odświeżenia |
| `BudgetScreen.test.tsx` | kosz → „Potwierdź usunięcie” | wiersz znika, fokus na nagłówku grupy |
|  | kosz → „Anuluj” / Escape | wiersz zostaje, fokus na koszu |
|  | kategoria z planem / z transakcją | liczba wpisów w pytaniu / powód i „Archiwizuj” |
|  | kosz w archiwum | usuwa wolną kategorię |
| `ClassesScreen.test.tsx` | pozycja i klasa: wolna / z historią | usunięta / powód i „Archiwizuj” |

## Kryteria akceptacji

1. `npm ci && npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → kod 0; CI zielone na SHA z pakietu.
2. Testy z tabeli wyżej istnieją i są zielone.
3. Playwright na `npm run preview`, 360 px, oba motywy:
   1. dodaj „Wydatek A” i usuń go koszem; po przeładowaniu nadal go nie ma;
   2. dodaj „Wydatek B” z planem i transakcją; kosz pokazuje powód, a „Archiwizuj” przenosi kategorię do archiwum;
   3. usuń transakcję, potem kategorię z archiwum; znika też jej wpis w planie;
   4. dodaj i usuń pozycję oraz klasę.

   Oczekiwane: `scrollWidth` dokumentu ≤ 360 na każdym kroku, brak błędów konsoli, zrzut panelu w raporcie.

## Review Focus

- Sprawdzenie i usunięcie w jednej transakcji; `inUse` niczego nie zmienia.
- Powiązania z kategorii zarchiwizowanych też blokują usunięcie.
- Fokus po otwarciu, anulowaniu i usunięciu.
