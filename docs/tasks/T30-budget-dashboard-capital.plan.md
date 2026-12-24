# T30 — plan wdrożenia

Spec: [`T30-budget-dashboard-capital.md`](T30-budget-dashboard-capital.md) (układ, kontrakty, przypadki brzegowe, pomiary). Gałąź `t30-budget-dashboard-capital` od świeżego `main`, najlepiej po merge'u T29 (oba zadania zmieniają `styles.css` i `texts.ts`). Każdy krok: czerwony test → kod → `npx vitest run <plik>` i `npm run typecheck` zielone → jeden commit `feat(t30): …`.

## Mapa plików

| Plik | Odpowiedzialność |
| ---- | ---------------- |
| `src/ui/budgetDashboardData.ts` | `toPlanMinor` w wierszu i sekcji, bez danych wykresów |
| `src/ui/AllocationChart.tsx` | wspólny pierścień, parametr `size` |
| `src/ui/BudgetCapitalCard.tsx` (nowy) | karta kapitału i jej stany |
| `src/ui/BudgetDashboardSection.tsx` | okres, podsumowanie, tabele; osadza kartę |
| `src/ui/App.tsx`, `BudgetScreen.tsx` | przekazanie `onGoToClasses` |
| `src/ui/styles.css` | sekcja „T30” na końcu; usunięte reguły starego układu |

## Kroki

1. **Karta kapitału.** Test `BudgetCapitalCard.test.tsx` przez `<App>` (dodawanie pozycji i wycen jak w `DashboardScreen.test.tsx`), karta jako `getByRole('region', { name: 'Kapitał' })`:
   - `Akcje` 750,00 i `Obligacje` 250,00 → tekst „1000,00 zł”, „75,00%”, „25,00%”, jeden `allocation-chart`; główny Pulpit pokazuje te same udziały;
   - pusta baza → `texts.emptyDashboardHint`, brak `allocation-chart`, klik „Przejdź do klas i pozycji” otwiera nagłówek „Klasy aktywów” (`texts.classesSectionTitle`);
   - klasa tylko z wyceną `-100,00` obok dodatniej → „—” zamiast udziału i `texts.negativeValuesNote`;
   - pozycja bez wyceny → `unvaluedHoldingsText([nazwa])`;
   - odrzucone `listValuations` (mock z `DashboardScreen.test.tsx`) → `texts.unknownError` w karcie, reszta pulpitu widoczna.

   Kod: `AllocationChart` dostaje `size = 240`, `innerRadius = size * 64 / 240`, `outerRadius = size * 104 / 240`, `stroke="var(--surface)"`. Karta używa `size={160}`, importuje wykres przez `lazy` i ma `fallback` 160 × 160. `BudgetScreen` i `BudgetDashboardSection` dostają `onGoToClasses`, w `App` to `() => setView('classes')`. Karta stoi pod podsumowaniem, a przy braku kategorii pod podpowiedzią `dashNoCategories`. **Gotowe, gdy:** oba pliki testów kapitału zielone.

2. **„Do planu” w danych.** Test w `budgetDashboardData.test.ts` (istniejące dane): wiersze wydatków mają `toPlanMinor` `-20_000` i `30_000`, sekcja `10_000`. Kod: `budgetMinor - trackedMinor` w `DashboardRow` i `DashboardSection`. **Gotowe, gdy:** test zielony.

3. **Tabele w trzech kolumnach.** Zmień oczekiwania w `BudgetDashboardSection.test.tsx`:
   - `Wydatek B` (1200 z 1000): nagłówek wiersza zawiera „120,00% planu”, komórki „1200,00 zł” z „z 1000,00 zł” oraz „-200,00 zł” z klasą `amount-negative`;
   - `Wydatek C` (200 bez planu): „bez planu”, brak drugiej linii w „Wykonanie”, `-200,00 zł` z klasą `amount-negative`;
   - oszczędność ponad plan: wartość ujemna bez `amount-negative`;
   - nagłówki kolumn: Kategoria, Wykonanie, Do planu.

   Kod: znak minus z `formatMoney`, bez własnego formatowania. Nowe teksty w `budgetTexts`: `dashColToPlan: 'Do planu'`, `dashNoPlan: 'bez planu'`, `dashOfPlanSuffix: 'planu'`, `dashCapitalTitle: 'Kapitał'`. `role="region"`, `tabIndex` i `aria-label` kontenera zostają. **Gotowe, gdy:** testy zielone.

4. **Podsumowanie.** Test: `kpi('Saldo okresu')` zwraca „2600,00 zł” i linię „Stopa oszczędności 20,00% · minęło {n} z {m} dni”; trzy rodzaje jak dziś; przy braku wpływów „Stopa oszczędności —”; `querySelectorAll('dt')` ma dokładnie 4 elementy. Kod: jedno `<dl aria-label={budgetTexts.dashKpiLabel}>` z saldem jako pierwszą, wyróżnioną pozycją. Klasy `.transaction-summary*` zostają, bo używa ich zakładka „Transakcje”. **Gotowe, gdy:** testy zielone.

5. **Usunięcie wykresów transakcji.** Test: brak nagłówka „Największe kategorie” i `budget-donut`; zakładka „Transakcje” bez `svg.recharts-surface`; zmiana miesiąca i roku nie zmienia tekstu karty kapitału. Kod: usuń `BudgetDonutChart.tsx`, `charts`, `DashboardSlice`, `SLICE_COLORS`, `OTHER_COLOR`, `sliceFill` z ich testami, teksty `dashOther`, `dashChartsTitle`, `dashColBudget`, `dashColCompl`, `dashColRemaining`, `dashColExcess`, `dashDays`, reguły `.dashboard-chart*`, `.budget-donut`, `.dashboard-legend*`, `.dashboard-kpi*` i zmienne `--chart-N`. **Gotowe, gdy:** `grep -rnE "chart-[1-5]|budget-donut|sliceFill|BudgetDonut" src` nic nie zwraca poza asercją braku w teście, a `domain/` nie ma zmian.

6. **Weryfikacja.** Komplet komend z kryterium 1, potem `npm run build` i skrypt Playwright poza repo z pomiarami z kryterium 3. Dane: 13 kategorii, 5 pozycji, jedna kwota `999 999,99 zł`, jedna nazwa 60 znaków bez spacji. **Gotowe, gdy:** pomiary spełnione, a zrzuty są w raporcie.

## Review Focus

- Karta kapitału przy błędzie `listValuations`: pulpit budżetu nadal działa (test w kroku 1).
- Klasa ujemna i pozycja bez wyceny: te same liczby co na głównym Pulpicie (krok 1).
- „Razem” w Wydatkach ponad plan: czerwone, także gdy część kategorii jest poniżej planu (krok 3).
- Rok bez danych: trzy puste tabele i niezmieniona karta kapitału (krok 5).
- `size` domyślne: główny Pulpit nadal ma pierścień 240 px (krok 6, pomiar).
