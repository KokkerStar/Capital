# T14 — Plan wdrożenia: siatka planu budżetu

> Dla Budowniczego. Kontrakty, tabela testów i kryteria są w [`T14-budget-plan-grid.md`](T14-budget-plan-grid.md). Plan ustala tylko kolejność i warunki ukończenia. Każdy krok idzie tak: czerwony test → kod → zielone testy. Jeden commit na krok (`feat(t14): …`).

**Gałąź:** `t14-budget-plan-grid` od świeżego `main`.

## Kroki

### 1. App: `listPlanEntries` i `setPlanAmount`

- `listPlanEntries({ year })` woła repozytorium z `fromMonth: 'YYYY-01'` i `toMonth: 'YYYY-12'`.
- `setPlanAmount`:
  1. waliduje wpis;
  2. sprawdza, czy kategoria istnieje i nie jest archiwalna;
  3. bierze istniejący wpis przez `getPlanEntry`;
  4. zero usuwa wpis albo nic nie robi; kwota dodatnia aktualizuje istniejący wpis lub tworzy nowy.
- Hook `usePlanEntries(year)` w `CapitalProvider` (wzorzec `useBudgetCategories`, klucz stanu: `service` + `year`), opakowanie `setPlanAmount` z `bump()`.
- **Gotowe, gdy:** testy `capitalService.test.ts` i `CapitalProvider.test.tsx` są zielone.

### 2. Dane widoku: `buildPlanGrid`

- Wejście to kategorie z archiwalnymi, w kolejności z `listBudgetCategories`, i wpisy.
- Kategorie archiwalne bez wpisu w roku odpadają.
- Wiersze dostają kwoty z `planRowTotals`. Sekcje to `planSectionTotals` liczone na kategoriach widocznych w siatce, a „Do rozdysponowania” to `toBeAllocated`.
- **Gotowe, gdy:** testy `budgetPlanData.test.ts` są zielone.

### 3. UI: `PlanCell`

- Stan lokalny `text`. Po zmianie zapisanej kwoty (props) tekst synchronizuje się tylko wtedy, gdy pole nie ma fokusu.
- Zapis w `commit()`:
  1. porównaj z ostatnio zapisanym tekstem;
  2. `parseAmountInput` (pusty tekst = 0);
  3. wywołaj `onSave(amountMinor)`.

  Flaga `committing` blokuje drugi zapis z `blur` po Enter.
- Escape przywraca tekst z props i robi `blur` bez zapisu.
- **Gotowe, gdy:** testy komórki w `BudgetPlanSection.test.tsx` (błąd, Escape, jeden zapis) są zielone.

### 4. UI: `BudgetPlanSection` i zakładka

- Pasek roku, trzy tabele, wiersz „Razem”, tabela „Do rozdysponowania”, pusty stan.
- Zakładka „Plan” w `BudgetScreen` między „Kategorie” i „Ustawienia”.
- Skróty i pełne nazwy miesięcy w `texts.ts` (`sty`…`gru`, `styczeń`…`grudzień`).
- Style: kontener z `overflow-x: auto`, przyklejona kolumna z tłem karty, pola o szerokości ok. 6rem, liczby do prawej, `amount-negative`.
- **Gotowe, gdy:** `npm test` jest zielone w całości.

### 5. Weryfikacja

- `npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → kod 0.
- Kryterium 3: scenariusz na `npm run preview` w szerokości 360 px i na desktopie. Sprawdź, że `scrollWidth` dokumentu nie przekracza szerokości okna. Zrzut 360 px trafia do raportu.
- **Gotowe, gdy:** PR z raportem i pakietem przekazania ma zielone CI.

## Review Focus

Tak jak w specyfikacji: jeden zapis na zmianę, puste pole = usunięcie, sumy z domeny, archiwalne tylko do odczytu, 360 px.
