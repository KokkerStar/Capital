# T17 — Plan wdrożenia: pulpit budżetu

> Dla Budowniczego. Kontrakty, tabela testów i kryteria są w [`T17-budget-dashboard.md`](T17-budget-dashboard.md). Plan ustala tylko kolejność i warunki ukończenia. Każdy krok idzie tak: czerwony test → kod → zielone testy. Jeden commit na krok (`feat(t17): …`).

## Kroki

### 1. Dane widoku: `buildBudgetDashboard`

- Wynik `categoryPerformance` z nazwami i flagą archiwum.
- Sekcje per rodzaj z `sortByPerformance` i sumami (`sumMinor`, `ratioBp`).
- `periodTotals`, `savingsRateBp`, `periodDays`.
- Wycinki z `topCategories`, udziały z `apportion`, kolory po kolejności.
- **Gotowe, gdy:** testy `budgetDashboardData.test.ts` są zielone.

### 2. UI: zakładka „Pulpit”, kafelki i tabele

- `BudgetDashboardSection` z paskiem okresu, `<dl>` kafelków i trzema tabelami.
- „Pulpit” jako pierwsza i domyślna zakładka w `BudgetScreen`; testy innych sekcji najpierw otwierają swoją zakładkę.
- **Gotowe, gdy:** testy sekcji (bez legendy) i `BudgetScreen.test.tsx` są zielone.

### 3. UI: wykresy z legendą

- `BudgetDonutChart` ładowany przez `lazy`, `aria-hidden`, 2 px odstępu między wycinkami.
- Legenda `ul` z kolorem, nazwą, kwotą i udziałem.
- **Gotowe, gdy:** `npm test` jest zielone w całości.

### 4. Weryfikacja

- `npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → kod 0; wykres w osobnym chunku.
- Kryterium 3: `npm run build` i scenariusz na `npm run preview` w szerokości 360 px i na desktopie; zrzut 360 px do raportu.
- **Gotowe, gdy:** PR z raportem i pakietem przekazania ma zielone CI.
