# T16 — Powiązanie oszczędności z kapitałem

## Status

`proposed` · czeka na akceptację Człowieka (razem z decyzją D20 w [`PLAN.md`](../../PLAN.md) §8) · plan zostanie dopisany po akceptacji

## Cel

Użytkownik wiąże kategorię oszczędności z klasą albo pozycją kapitału. Transakcje oszczędności w takiej kategorii są wtedy wpłatami na kapitał, a ekran „Klasy i pozycje” pokazuje przy pozycji i klasie sumę wpłat z budżetu.

## Kontekst

- [`PLAN.md`](../../PLAN.md): §4 model danych (`budgetCategories.linkedAssetClassId?`, `linkedHoldingId?`), §5 reguła 11; §8 D14, D16, D17, D19, **D20 (proponowana w tym PR)**.
- Na `main`:
  - pola `linkedAssetClassId?` i `linkedHoldingId?` są już w `BudgetCategory`, w storage v2 i w kopii zapasowej v2, więc schemat i format kopii się nie zmieniają;
  - `src/app/` (`CapitalService` z T13–T15, `useBudgetCategories`, `useTransactions`, `useAssetClasses`, `useHoldings`, `useToday`);
  - `src/ui/BudgetCategoriesSection.tsx` (wiersze kategorii), `AssetClassItem.tsx`, `HoldingItem.tsx`.
- Poza zakresem:
  - wycena vs wpłaty na pulpicie kapitału i zysk z inwestycji (później, po T17);
  - wypłaty z kapitału (transakcje oszczędności są zawsze dodatnie, D14);
  - automatyczne tworzenie wycen z wpłat.

## Kontrakty

### Domena

Nowy plik `src/domain/budget/contributions.ts`, eksport przez `src/domain/index.ts`:

```ts
export type CapitalLink = { assetClassId: string } | { holdingId: string };

/** Powiązanie kategorii; przy obu polach ustawionych (dane spoza aplikacji) wygrywa pozycja. */
export function categoryLink(category: BudgetCategory): CapitalLink | undefined;

export interface CapitalContributions {
  byHolding: ReadonlyMap<string, number>; // wpłaty z kategorii powiązanych z pozycją
  byClass: ReadonlyMap<string, number>;   // wpłaty z kategorii powiązanych z klasą + suma jej pozycji
  totalMinor: number;                     // wszystkie policzone wpłaty
}

export function capitalContributions(input: {
  transactions: readonly Transaction[];
  categories: readonly BudgetCategory[]; // z archiwalnymi
  holdings: readonly Holding[];          // z archiwalnymi
  assetClasses: readonly AssetClass[];   // z archiwalnymi
  asOf: IsoDate;
}): CapitalContributions;
```

Reguły (D20):

- Liczą się tylko transakcje `kind: 'savings'` z `date ≤ asOf` (bez planowanych z przyszłości), po dacie transakcji.
- Kategoria powiązana z pozycją: kwota trafia do `byHolding[holdingId]` i do `byClass[holding.assetClassId]` (klasa bieżąca pozycji).
- Kategoria powiązana z klasą: kwota trafia tylko do `byClass[assetClassId]`.
- Powiązanie z nieistniejącą pozycją lub klasą jest pomijane (kwota nie liczy się nigdzie).
- Archiwalne kategorie, pozycje i klasy liczą się normalnie.
- Sumy przez `sumMinor` (bezpieczne liczby całkowite).

### App

`src/app/capitalService.ts`, nowa metoda `CapitalService`:

```ts
setBudgetCategoryLink(
  id: string,
  link: CapitalLink | null,
): Promise<BudgetCommandResult<BudgetCategory>>;
```

Reguły:

- Brak kategorii → `NotFoundError`.
- Kategoria innego rodzaju niż `savings` → `err([{ field: 'kind', code: 'kindMismatch' }])`.
- Cel musi istnieć i być aktywny; wyjątek: cel równy obecnemu powiązaniu (można zapisać bez zmian, gdy cel jest już archiwalny). Inaczej `err([{ field: 'link', code: 'required' }])`.
- Zapis ustawia dokładnie jedno z pól `linkedAssetClassId` / `linkedHoldingId` i usuwa drugie; `null` usuwa oba. Nowe `updatedAt`.
- `CapitalProvider` podbija `version` po `ok`.

Kontrakty innych metod się nie zmieniają; `renameBudgetCategory`, `moveBudgetCategory` i `setBudgetCategoryArchived` zachowują powiązanie.

### Dane widoku

Nowy `src/ui/capitalLinkData.ts`:

```ts
export interface LinkOption {
  value: string;   // 'class:<id>' | 'holding:<id>'
  label: string;   // klasa: nazwa; pozycja: „Nazwa (Klasa)”; archiwalny cel: + „ (archiwum)”
  group: 'classes' | 'holdings';
}
/** Aktywne klasy i pozycje w kolejności `order`, plus obecny cel, jeśli jest archiwalny. */
export function linkOptions(input: {
  assetClasses: readonly AssetClass[];
  holdings: readonly Holding[];
  current: CapitalLink | undefined;
}): LinkOption[];
export function linkToValue(link: CapitalLink | undefined): string; // '' gdy brak
export function valueToLink(value: string): CapitalLink | null;
/** Tekst powiązania w wierszu kategorii, np. „Fundusz A” albo „Pozycja A (Fundusz A)”; undefined, gdy cel nie istnieje. */
export function linkLabel(link, assetClasses, holdings): string | undefined;
```

### UI

- `BudgetCategoriesSection.tsx`, tylko sekcja „Oszczędności”:
  - aktywny wiersz pokazuje „Powiązanie: <cel>” albo „Bez powiązania z kapitałem”;
  - przycisk „Powiąż z kapitałem: <nazwa kategorii>” (tekst „Powiąż”) otwiera w wierszu `select` „Powiązanie z kapitałem” z opcją „Brak”, grupami „Klasy” i „Pozycje” (`optgroup`) oraz przyciskami „Zapisz” / „Anuluj”; Escape anuluje;
  - błąd z serwisu pokazuje się przy polu: „Wybierz aktywną klasę lub pozycję.”;
  - zarchiwizowane kategorie oszczędności pokazują powiązanie tylko jako tekst.
- `ClassesScreen` (przez `AssetClassItem.tsx` i `HoldingItem.tsx`):
  - pozycja z wpłatami > 0 pokazuje „Wpłaty z budżetu: <kwota>” pod wyceną;
  - klasa z wpłatami > 0 pokazuje „Wpłaty z budżetu: <kwota>” w nagłówku;
  - dane: `capitalContributions` z `useTransactions()`, `useBudgetCategories({ includeArchived: true })`, `useHoldings({ includeArchived: true })`, `useAssetClasses({ includeArchived: true })` i `useToday()`, liczone raz w `ClassesScreen` i przekazane w dół propsami.
- Teksty w `texts.ts`; style wierszy zawijają się przy 360 px.

## Pliki

```
src/domain/budget/contributions.ts             + contributions.test.ts   (nowe)
src/domain/index.ts
src/app/capitalService.ts                      + capitalService.test.ts
src/app/CapitalProvider.tsx                    + CapitalProvider.test.tsx
src/ui/capitalLinkData.ts                      + capitalLinkData.test.ts   (nowe)
src/ui/BudgetCategoriesSection.tsx             + BudgetScreen.test.tsx
src/ui/ClassesScreen.tsx
src/ui/AssetClassItem.tsx
src/ui/HoldingItem.tsx                         + ClassesScreen.test.tsx
src/ui/texts.ts
src/ui/styles.css
```

## Ograniczenia

- Bez nowych zależności, bez zmian w `storage/`, schemacie i formacie kopii zapasowej.
- Kwoty w groszach; `asOf` przekazywane parametrem (`useToday`), bez `Date.now()` w domenie.
- Fixtures syntetyczne („Oszczędność C”, „Fundusz A”, „Pozycja A”).
- TDD: domena → app → dane widoku → UI.

## Kryteria akceptacji

1. `npm ci && npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → kod 0; `ci.yml` zielone na SHA z pakietu.
2. Testy z tabeli niżej istnieją i są zielone; dotychczasowe przechodzą.
3. Scenariusz ręczny na `npm run preview` w szerokości 360 px i na desktopie:
   1. W „Klasy i pozycje” dodaj pozycję „Pozycja A” w klasie „Akcje”.
   2. W „Budżet → Kategorie” dodaj „Oszczędność C” i powiąż ją z „Pozycja A (Akcje)”.
   3. Dodaj „Oszczędność D” i powiąż ją z klasą „Obligacje”.
   4. W „Transakcje” dodaj oszczędność 500 w „Oszczędność C” z dzisiejszą datą, 300 w „Oszczędność D” z dzisiejszą datą i 200 w „Oszczędność C” z datą za miesiąc.
   5. Przeładuj stronę i otwórz „Klasy i pozycje”.

   Oczekiwane:
   - „Pozycja A” i klasa „Akcje” pokazują „Wpłaty z budżetu: 500,00 zł” (wpłata z przyszłości się nie liczy);
   - „Obligacje” pokazuje „Wpłaty z budżetu: 300,00 zł”;
   - powiązania są widoczne w „Kategoriach” po przeładowaniu;
   - strona nie ma poziomego scrolla.

   Dowód: opis i zrzut 360 px w raporcie.

| Plik testu | Przypadek | Oczekiwane |
| ---------- | --------- | ---------- |
| `contributions.test.ts` | oszczędność w kategorii powiązanej z pozycją | kwota w `byHolding` i w `byClass` klasy pozycji |
|  | oszczędność w kategorii powiązanej z klasą | kwota tylko w `byClass` |
|  | transakcja z datą po `asOf` / wydatek w powiązanej kategorii / kategoria bez powiązania | nie liczy się |
|  | powiązanie z nieistniejącą pozycją lub klasą | nie liczy się nigdzie, brak wyjątku |
|  | archiwalna kategoria i archiwalna pozycja | liczą się |
|  | `categoryLink` z oboma polami | zwraca `{ holdingId }` |
| `capitalService.test.ts` | powiązanie z aktywną pozycją, potem z klasą | ustawione jedno pole, drugie usunięte; nowe `updatedAt` |
|  | `null` | oba pola usunięte |
|  | kategoria `expense` | `err` `kindMismatch` na `kind` |
|  | cel nieistniejący / archiwalny | `err` `required` na `link` |
|  | ponowny zapis obecnego, już archiwalnego celu | `ok` |
|  | nieistniejąca kategoria | `NotFoundError` |
|  | zmiana nazwy i archiwizacja powiązanej kategorii | powiązanie zachowane |
| `CapitalProvider.test.tsx` | `useBudgetCategories` po `setBudgetCategoryLink` | lista odświeżona |
| `capitalLinkData.test.ts` | `linkOptions` | aktywne klasy i pozycje w kolejności, etykieta pozycji z klasą, archiwalny obecny cel z „(archiwum)” |
|  | `linkToValue` / `valueToLink` | przejście tam i z powrotem; `''` ↔ `null` |
| `BudgetScreen.test.tsx` | powiązanie kategorii oszczędności z pozycją | wiersz „Powiązanie: Pozycja A (Akcje)”; po „Brak” → „Bez powiązania z kapitałem” |
|  | sekcje „Wpływy” i „Wydatki” | brak przycisku „Powiąż” |
|  | Escape w edycji powiązania | edycja zamknięta, powiązanie bez zmian |
| `ClassesScreen.test.tsx` | oszczędności w kategoriach powiązanych z pozycją i z klasą | „Wpłaty z budżetu: …” przy pozycji i klasie; brak tekstu przy klasie bez wpłat |

## Review Focus

- Reguły liczenia wpłat (rodzaj, `asOf`, pozycja → klasa, cele nieistniejące) i brak wpływu na dotychczasowe obliczenia portfela.
- Niezmiennik „najwyżej jedno pole powiązania” w zapisie.
- Granice warstw: `ui/` liczy wpłaty przez domenę i hooki, bez importu `storage/`.
- 360 px i dostępność: etykiety przycisków z nazwą kategorii, komunikat przy polu.
