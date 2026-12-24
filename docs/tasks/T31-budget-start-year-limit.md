# T31 — Budżet zaczyna się od roku startowego

## Status

`approved` · zlecone wprost przez Człowieka 2026-12-24, specyfikacja i wdrożenie w jednym PR (decyzja D33).

## Cel

Pulpit, Plan i Transakcje nie pozwalają cofnąć się przed „Rok startowy” z Ustawień. Wcześniejsze dane zostają zapisane i wracają po zmniejszeniu tego roku.

## Kontekst

`budgetStartYear` był dotąd tylko zapisywany i walidowany; żaden ekran go nie używał. Domyślna wartość to bieżący rok, więc zwykłe ograniczenie ukryłoby 1 stycznia dane z poprzedniego roku osobie, która nigdy nie zapisała ustawień.

## Kontrakty

- `firstBudgetMonth(startYear): IsoMonth` i `clampToStartYear(month, startYear): IsoMonth` w `domain/budget/startYear.ts`.
- `getBudgetSettings()` bez zapisanych ustawień zwraca jako rok startowy wcześniejszy z lat: bieżący, najstarszy wpis planu, najstarsza transakcja. Zapisana wartość wraca bez zmian.

## Pliki

- `src/domain/budget/startYear.ts` (+ test), `src/domain/index.ts`
- `src/app/capitalService.ts` (+ test)
- `src/ui/BudgetDashboardSection.tsx`, `BudgetPlanSection.tsx`, `BudgetTransactionsSection.tsx`, `TransactionForm.tsx`, `BudgetSettingsForm.tsx`, `texts.ts`, `styles.css` (+ testy)
- `PLAN.md`, `docs/tasks/T30-budget-dashboard-capital.md` (status)

## Ograniczenia

- Bez zmian schematu bazy i formatu kopii. Nic nie jest usuwane.
- Saldo narastające nadal liczy wszystkie transakcje, także sprzed roku startowego.
- Import nie jest ograniczany: starsze wiersze zapisują się i są ukryte do zmiany roku.

## Kryteria akceptacji

1. Na granicy strzałka wstecz jest nieaktywna: rok startowy w Pulpicie i Planie rocznym, styczeń roku startowego w Planie miesięcznym i Transakcjach.
2. Rok startowy późniejszy niż bieżący: ekrany otwierają się na jego styczniu.
3. Po zmniejszeniu roku startowego wcześniejsze dane znów widać.
4. Bez zapisanych ustawień dane z poprzednich lat pozostają dostępne po zmianie roku kalendarzowego.
5. Transakcji z datą sprzed roku startowego nie da się zapisać w formularzu; komunikat wskazuje Ustawienia.
6. Pod polem „Rok startowy” jest zdanie wyjaśniające skutek.
