# T25 — plan wdrożenia

Spec: [`T25-delete-items.md`](T25-delete-items.md) (kontrakty, tabela testów, teksty). Gałąź `t25-delete-items` od `main` z zmergowanym T24. Każdy krok: czerwony test → kod → `npx vitest run <plik>` i `npm run typecheck` zielone → jeden commit `feat(t25): …`.

## Mapa plików

| Plik | Odpowiedzialność |
| ---- | ---------------- |
| `src/storage/deletions.ts` | liczniki użycia i trzy atomowe usunięcia |
| `src/app/capitalService.ts`, `CapitalProvider.tsx` | przekazanie do storage, odświeżenie po `deleted` |
| `src/ui/DeletePanel.tsx` | panel potwierdzenia albo blokady; bez wiedzy o rodzaju elementu |
| `src/ui/texts.ts` | pytania i powody z liczebnikami |
| sekcje list w `ui/` | kosz, jeden otwarty panel, fokus |

## Kroki

1. **Storage: kategoria.** Testy z `deletions.test.ts` dla kategorii, w tym błąd w trakcie i `deleteImportBatch` po usunięciu. Jedna transakcja `readwrite` na `budgetCategories`, `transactions`, `budgetPlanEntries`; liczniki z indeksów `by-category` i `by-category-month`, jak w `deleteImportBatch`. Przy `inUse` transakcja kończy się bez zapisu. **Gotowe, gdy:** testy kategorii zielone.

2. **Storage: pozycja i klasa.** Pozycja: `holdings`, `valuations` (indeks `by-holding`), `budgetCategories`. Klasa: `assetClasses`, `holdings` (indeks `by-assetClass`), `budgetCategories`. Powiązania liczone przeglądem wszystkich kategorii. Eksport w `src/storage/index.ts`. **Gotowe, gdy:** `deletions.test.ts` zielony w całości.

3. **App.** Sześć metod `CapitalService`; w `CapitalProvider` `bump()` tylko dla `status === 'deleted'`. **Gotowe, gdy:** nowe przypadki w `capitalService.test.ts` i `CapitalProvider.test.tsx` zielone.

4. **`DeletePanel` i kategorie.** Funkcje w `texts.ts`: `deleteQuestion(name, planEntries?)`, `categoryInUseText(n)`, `holdingInUseText(usage)`, `assetClassInUseText(usage)`; liczebniki przez `pluralPl`, a przy dwóch powodach (historia i powiązanie) tekst podaje oba. Kosz pobiera użycie, potem otwiera panel. Identyfikator otwartego panelu trzyma `BudgetCategoriesSection`, więc na ekranie jest najwyżej jeden, także z archiwum. **Gotowe, gdy:** przypadki `BudgetScreen.test.tsx` zielone.

5. **Pozycje, klasy, archiwum.** To samo w `HoldingItem`, `AssetClassItem`, `ArchivedSection`; identyfikator panelu trzyma `ClassesScreen`. **Gotowe, gdy:** przypadki `ClassesScreen.test.tsx` zielone.

6. **Weryfikacja.** Komplet komend z kryterium 1, `npm run build`, potem Playwright poza repo wg kryterium 3. **Gotowe, gdy:** wyniki i zrzut panelu są w raporcie.

## Review Focus

- Element zyskuje historię po otwarciu panelu: test w kroku 4 dodaje transakcję przez serwis przed potwierdzeniem i oczekuje wariantu zablokowanego.
- Podwójne kliknięcie potwierdzenia: test w kroku 4 oczekuje jednego wywołania usunięcia.
- Element usunięty w innej karcie (`notFound`): komunikat błędu, panel zamknięty.
- Błąd odczytu użycia: komunikat przy wierszu, żaden panel się nie otwiera.
