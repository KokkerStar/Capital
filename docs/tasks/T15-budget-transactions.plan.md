# T15 — Plan wdrożenia: rejestr transakcji

> Dla Budowniczego. Kontrakty, tabela testów i kryteria są w [`T15-budget-transactions.md`](T15-budget-transactions.md). Plan ustala tylko kolejność i warunki ukończenia. Każdy krok idzie tak: czerwony test → kod → zielone testy. Jeden commit na krok (`feat(t15): …`).

**Gałąź:** `t15-budget-transactions` od świeżego `main`.

## Kroki

### 1. App: przypadki użycia i hook

- `listTransactions`, `addTransaction`, `updateTransaction`, `deleteTransaction` w `CapitalService`.
- Wspólna funkcja `resolveTransactionCategory(input, currentCategoryId?)` zwraca kategorię albo `err` `required`. Zasady: dla dodawania kategoria musi być aktywna; przy edycji wystarczy aktywna albo równa obecnej.
- `details`: wynik walidacji ma przyciętą wartość. Przy edycji brak `details` oznacza usunięcie pola, a nie pozostawienie starego.
- Opakowania z `bump()` w `CapitalProvider` i hook `useTransactions({ to })`.
- **Gotowe, gdy:** testy `capitalService.test.ts` i `CapitalProvider.test.tsx` są zielone.

### 2. Dane widoku: `buildMonthView`

- Kolejność działań:
  1. `buildLedger(wszystkie, shift)` daje saldo i datę efektywną dla każdej transakcji;
  2. wybierz wiersze z `monthOf(date) === month`;
  3. nałóż filtry `kind` i `categoryId`.
- `totals = periodTotals(wszystkie, { kind: 'month', month }, shift)`, a `closingBalanceMinor = balanceAt(wszystkie, periodRange(...).end)`.
- **Gotowe, gdy:** testy `budgetTransactionsData.test.ts` są zielone.

### 3. UI: formularz

- `TransactionForm` z polami, walidacją kwoty po stronie UI (`parseAmountInput`, wartość ujemna → „Wpisz kwotę większą od zera.”) i mapowaniem kodów z serwisu na pola.
- Po zmianie rodzaju lista kategorii się filtruje, a wybrana kategoria się zeruje, jeśli nie pasuje.
- **Gotowe, gdy:** testy formularza w `BudgetTransactionsSection.test.tsx` są zielone.

### 4. UI: sekcja i zakładka

- `BudgetTransactionsSection` zawiera pasek miesiąca, podsumowanie `<dl>`, filtry, listę, edycję w wierszu i usuwanie z potwierdzeniem.
- Dane: `useTransactions({ to: ostatni dzień miesiąca })`, `useBudgetCategories({ includeArchived: true })`, `useBudgetSettings()`.
- Zakładka „Transakcje” w `BudgetScreen` między „Plan” i „Ustawienia”.
- Teksty w `texts.ts`, style wierszy (zawijanie przy 360 px, `amount-negative`).
- **Gotowe, gdy:** `npm test` jest zielone w całości.

### 5. Weryfikacja

- `npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → kod 0.
- Kryterium 3: scenariusz na `npm run preview` w szerokości 360 px i na desktopie. Sprawdź, że strona nie przewija się w poziomie. Zrzut 360 px trafia do raportu.
- **Gotowe, gdy:** PR z raportem i pakietem przekazania ma zielone CI.

## Review Focus

Tak jak w specyfikacji: salda niezależne od filtrów, podsumowanie po dacie efektywnej, zasady kategorii, usuwanie z potwierdzeniem oraz 360 px.
