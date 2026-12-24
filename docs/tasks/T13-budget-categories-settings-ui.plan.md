# T13 — Plan wdrożenia: UI budżetu (kategorie i ustawienia)

> Dla Budowniczego. Kontrakty, tabela testów i kryteria są w [`T13-budget-categories-settings-ui.md`](T13-budget-categories-settings-ui.md). Plan ustala tylko kolejność i warunki ukończenia. Każdy krok idzie tak: czerwony test → kod → zielone testy. Jeden commit na krok (`feat(t13): …`).

**Gałąź:** `t13-budget-categories-ui` od świeżego `main`.

## Kroki

### 1. Domena: duplikaty nazw

- `BudgetValidationCode` dostaje `'duplicateName'`, a `isDuplicateCategoryName` ląduje w `validation.ts`. Eksport w `domain/index.ts`.
- Porównanie: `name.trim().toLocaleLowerCase('pl-PL')`. Pomija rekordy archiwalne, inny `kind` oraz `excludeId`.
- **Gotowe, gdy:** `npx vitest run src/domain/budget` jest zielone.

### 2. Storage: zapis wielu kategorii

- `putBudgetCategories(db, records)` zapisuje w jednej transakcji `readwrite` na `budgetCategories`. Przed otwarciem transakcji sprawdza `assertNonEmptyId` dla każdego rekordu. Eksport w `storage/index.ts`.
- **Gotowe, gdy:** testy `repositories.test.ts` są zielone.

### 3. App: przypadki użycia i hooki

- Metody `CapitalService` z kontraktu. `nextOrder` liczony z kategorii tego samego rodzaju (`includeArchived: true`).
- `moveBudgetCategory` działa tak:
  1. pobiera niearchiwalne kategorie rodzaju w kolejności z `listBudgetCategories`;
  2. znajduje indeks rekordu i jego sąsiada;
  3. zamienia `order`, podbija `updatedAt` obu rekordów i zapisuje je przez `putBudgetCategories`.

  Jeśli dwa rekordy mają ten sam `order` (np. po imporcie), najpierw nadaj całej liście kolejne `order` 0..n-1, a dopiero potem zamień.
- `getBudgetSettings` i `updateBudgetSettings` z `defaultBudgetSettings(deps.today())`.
- `CapitalProvider`: hooki `useBudgetCategories` i `useBudgetSettings`. Metody zmieniające dane podbijają `version` przez ten sam mechanizm co metody kapitału.
- **Gotowe, gdy:** testy `capitalService.test.ts` i `CapitalProvider.test.tsx` są zielone.

### 4. UI: ekran i nawigacja

- `App.tsx`: widok `'budget'` i przycisk „Budżet”.
- `BudgetScreen.tsx` z zakładkami. `BudgetCategoriesSection.tsx` z trzema sekcjami, formularzem dodawania, edycją nazwy w miejscu (pole + „Zapisz” / „Anuluj”, jak w `AssetClassItem`) i archiwum. `BudgetSettingsForm.tsx`.
- Wszystkie teksty dodaj w `texts.ts`, a style (zawijanie przycisków, 360 px) w `styles.css`.
- **Gotowe, gdy:** `npm test` jest zielone w całości, łącznie z `App.test.tsx` (4 pozycje nawigacji).

### 5. Weryfikacja

- `npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → kod 0.
- Kryterium 3: scenariusz ręczny na `npm run preview` w szerokości 360 px i na desktopie. Zrzut 360 px trafia do raportu.
- **Gotowe, gdy:** PR z raportem i pakietem przekazania ma zielone CI.

## Review Focus

Tak jak w specyfikacji: niezmienny `kind`, unikalność nazw (także przy przywracaniu), zamiana kolejności w jednej transakcji, brak zapisu ustawień do czasu „Zapisz” oraz dostępność.
