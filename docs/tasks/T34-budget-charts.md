# T34 — Wykresy budżetu na pulpicie

## Status

`approved` · zlecone wprost przez Człowieka 2026-12-24 (cztery wykresy ze zrzutu arkusza). Wdrożenie w tym samym PR; szczegóły (D36) do potwierdzenia w PR.

## Cel

„Budżet → Pulpit” pokazuje pod wykresem kapitału te same cztery wykresy co „Budget Dashboard” w arkuszu: słupki wykonania i planu w miesiącach oraz podział wpływów, wydatków i oszczędności na kategorie.

## Kontekst

- `PLAN.md` §5 (reguły 4, 6, 10), §8: D4, D15, D21, D32, **D36**.
- D32 usunęła pierścienie z transakcji, żeby na pulpicie nie było ścisku. T34 je przywraca w zwartym układzie: na telefonie widać jeden naraz.
- Do ponownego użycia: `topCategories` (`domain/`), `buildBudgetDashboard`, `Segmented`.

## Zachowanie

Kolejność na ekranie: okres → podsumowanie → kapitał → **wykonanie i plan** → **kategorie** → tabele.

1. **„Wykonanie i plan w {rok}”:** 12 miesięcy, w każdym trzy słupki (Wpływy, Wydatki, Oszczędności). Jasny szeroki słupek to plan, pełny węższy to wykonanie, więc przekroczenie wystaje ponad plan. Zawsze cały wybrany rok, także gdy okresem jest miesiąc. Kwoty miesiąca w dymku po najechaniu albo dotknięciu.
2. **„Kategorie”:** trzy pierścienie z wykonania w wybranym okresie: 5 największych kategorii i „Pozostałe”, obok legenda z kwotami i suma. Od 601 px trzy kolumny; do 600 px przełącznik i jeden pierścień naraz, na start Wydatki.
3. **Kolory** jak w arkuszu: wpływy zielone, wydatki różowe, oszczędności niebieskie; kategorie to odcienie koloru rodzaju, „Pozostałe” szare.

| Przypadek | Wynik |
| --------- | ----- |
| Rok bez planu i transakcji | karta słupków ukryta |
| Okres bez wykonania | karta kategorii ukryta |
| Jeden rodzaj bez wykonania | „Brak danych w tym okresie.” zamiast pierścienia |
| Wykonanie bez planu albo plan bez wykonania | sam pełny albo sam jasny słupek |
| Późny wpływ przesunięty (reguła 4) | liczony w miesiącu daty efektywnej, tak jak w tabelach |
| Kategoria zarchiwizowana z danymi | liczona (D15) |

Poza zakresem: pola wyboru serii z arkusza, wykresy w „Transakcjach” (zostają listą, D32).

## Kontrakty

```ts
// src/domain/budget/charts.ts
export interface MonthlyAmounts {
  month: IsoMonth;
  tracked: Record<BudgetKind, number>;
  budget: Record<BudgetKind, number>;
}
export function monthlyPerformance(input: {
  categories: readonly BudgetCategory[];
  planEntries: readonly BudgetPlanEntry[];
  transactions: readonly Transaction[];
  year: number;
  shift: BudgetSettings['lateIncomeShift'];
}): MonthlyAmounts[]; // zawsze 12

// src/ui/budgetDashboardData.ts — BudgetDashboard
year: number;
months: MonthlyAmounts[];
// DashboardSection
slices: DashboardSlice[]; // { id, label, amountMinor, color }
```

## Pliki

```
src/domain/budget/charts.ts, src/domain/index.ts
src/ui/budgetDashboardData.ts, BudgetDashboardSection.tsx
src/ui/BudgetMonthsCard.tsx, BudgetMonthsChart.tsx (nowe)
src/ui/BudgetCategoriesCard.tsx, BudgetDonutChart.tsx (nowe)
src/ui/texts.ts, styles.css
testy obok zmienianych plików; PLAN.md; status T33
```

## Ograniczenia

- Bez zmian w `storage/`, `app/`, schemacie i kopii. Bez nowych zależności. Recharts nadal ładowany leniwie.
- Wykresy mają `aria-hidden`; dane niosą legenda i tabela dla czytników ekranu.

## Kryteria akceptacji

1. lint, format:check, typecheck, test, build → 0; CI zielone.
2. Suma 12 miesięcy każdego rodzaju = wykonanie i plan tego rodzaju dla „Cały rok”; suma wycinków = „Razem” w tabeli.
3. Zmiana miesiąca zmienia pierścienie, a nie zmienia słupków; zmiana roku zmienia oba.
4. 360 i 320 px: 0 px poziomego przewijania strony; na telefonie widoczny jeden pierścień, na 1280 px trzy w jednym wierszu.
5. Zakładka „Transakcje” bez wykresów; brak błędów konsoli w obu motywach.
