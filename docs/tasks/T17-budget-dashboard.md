# T17 — Pulpit budżetu

## Status

`approved` · zaakceptowane przez Człowieka 2026-12-24 (razem z D21) · plan: [`T17-budget-dashboard.plan.md`](T17-budget-dashboard.plan.md)

## Cel

Użytkownik otwiera „Budżet” i od razu widzi pulpit wybranego okresu (miesiąc albo cały rok): wykonanie wobec planu dla wpływów, wydatków i oszczędności, saldo okresu, stopę oszczędności, upływ dni, tabelę wykonania per kategoria i wykresy top 5 kategorii.

## Kontekst

- [`PLAN.md`](../../PLAN.md): §5 „Budget Dashboard” i „Calculations”, reguły 6–10; §8 D15, D17, D18, D19, **D21**.
- Na `main`:
  - `src/domain/budget/` (`categoryPerformance`, `periodTotals`, `savingsRateBp`, `periodDays`, `topCategories`, `sortByPerformance`, `ratioBp`), `shared/percent.ts` (`formatShareBp`);
  - `src/app/` (`useBudgetCategories`, `usePlanEntries(year)`, `useTransactions`, `useBudgetSettings`, `useToday`);
  - `src/ui/` (`BudgetScreen` z zakładkami, `DashboardScreen` + `AllocationChart` jako wzorzec leniwie ładowanego wykresu `recharts`).
- Poza zakresem: wykres miesięczny wykonania vs plan (trend), porównanie wpłat z wyceną kapitału, eksport, import (T18+).

## Kontrakty

### Dane widoku

Nowy `src/ui/budgetDashboardData.ts`:

```ts
export interface DashboardRow extends CategoryPerformance {
  name: string;
  archived: boolean;
}
export interface DashboardSection {
  kind: BudgetKind;
  rows: DashboardRow[];            // sortByPerformance
  trackedMinor: number;            // Σ wierszy
  budgetMinor: number;             // Σ wierszy
  complBp: number | null;          // ratioBp(tracked, budget)
  remainingMinor: number;          // Σ wierszy
  excessMinor: number;             // Σ wierszy
}
export interface DashboardSlice {
  id: string;                      // categoryId albo 'other'
  label: string;                   // nazwa kategorii albo „Pozostałe”
  amountMinor: number;
  shareBp: number;                 // udział w sumie wycinków danego rodzaju
  color: string;                   // z SLICE_COLORS po kolejności; „Pozostałe” zawsze OTHER_COLOR
}
export interface BudgetDashboard {
  totals: PeriodTotals;            // periodTotals (po dacie efektywnej)
  savingsRateBp: number | null;    // savingsRateBp(totals, mode)
  days: { total: number; elapsed: number };
  sections: DashboardSection[];    // income, expense, savings (zawsze 3, także puste)
  charts: { kind: BudgetKind; slices: DashboardSlice[] }[]; // topCategories(rows, kind), 5 + „Pozostałe”
}
export const SLICE_COLORS: readonly string[];   // 5 kolorów, przechodzą walidator palety (CVD, jasność); kontrast < 3:1 równoważy legenda i tabele
export const OTHER_COLOR: string;
export function buildBudgetDashboard(input: {
  categories: readonly BudgetCategory[];   // z archiwalnymi
  planEntries: readonly BudgetPlanEntry[]; // co najmniej rok okresu
  transactions: readonly Transaction[];    // wszystkie
  period: BudgetPeriod;
  settings: BudgetSettings;
  today: IsoDate;
}): BudgetDashboard;
```

- Udziały wycinków liczone przez istniejący helper rozdziału (`apportion` z `shared/`), żeby suma udziałów rodzaju = 10000 bp.
- Kategorie bez nazwy w liście (np. usunięte z danych) mają etykietę „(brak kategorii)”.

### UI

- `BudgetScreen.tsx`: zakładki w kolejności „Pulpit”, „Kategorie”, „Plan”, „Transakcje”, „Ustawienia”; domyślnie „Pulpit” (D21).
- Nowy `BudgetDashboardSection.tsx`:
  - pasek okresu: „Poprzedni rok” / „Następny rok” (‹ ›) z rokiem oraz `select` „Okres” z opcjami „Cały rok” i 12 miesiącami; domyślnie rok i miesiąc z `useToday()`;
  - kafelki KPI (`<dl>`):
    - „Wpływy”, „Wydatki”, „Oszczędności”: kwota wykonana i pod nią „z planu X” (suma budżetu sekcji);
    - „Saldo okresu” (ujemne z `amount-negative`);
    - „Stopa oszczędności”: `formatShareBp` albo „—”, gdy brak wpływów; podpis z trybem z ustawień;
    - „Dni”: „N z M” (dni upłynięte z dni okresu);
  - trzy tabele wykonania (`caption` = rodzaj): kolumny „Kategoria”, „Wykonanie”, „Plan”, „% planu”, „Pozostało”, „Przekroczenie”; wiersz „Razem” w `tfoot`; „% planu” = `formatShareBp` albo „—”; przekroczenie > 0 z `amount-negative`; archiwalne kategorie z dopiskiem „(archiwum)”; pusta sekcja: „Brak danych w tym okresie.”;
  - wykresy: dla każdego rodzaju z niepustymi wycinkami donut `recharts` (leniwie ładowany, `aria-hidden`) i obok legenda `ul` z kolorem, nazwą, kwotą i udziałem (legenda niesie dane, kolor nie jest jedynym nośnikiem);
  - brak kategorii: „Dodaj kategorie w zakładce Kategorie, aby zobaczyć pulpit.”.
- Nowy `BudgetDonutChart.tsx` (domyślny eksport do `lazy`), wzorowany na `AllocationChart`.
- `styles.css`: kafelki w siatce (`auto-fit`, min 9rem), tabele z poziomym scrollem w `wrapperze` jak w planie, wykres i legenda jedno pod drugim przy 360 px; bez poziomego scrolla strony.
- Teksty w `texts.ts`.

## Pliki

```
src/ui/budgetDashboardData.ts                  + budgetDashboardData.test.ts   (nowe)
src/ui/BudgetDashboardSection.tsx              (nowy)
src/ui/BudgetDonutChart.tsx                    (nowy)
src/ui/BudgetDashboardSection.test.tsx         (nowy)
src/ui/BudgetScreen.tsx                        + BudgetScreen.test.tsx
src/ui/BudgetPlanSection.test.tsx              (otwarcie zakładki „Kategorie” po zmianie domyślnej)
src/ui/BudgetTransactionsSection.test.tsx      (j.w.)
src/ui/ClassesScreen.test.tsx                  (j.w.)
src/ui/texts.ts
src/ui/styles.css
```

## Ograniczenia

- Bez nowych zależności, bez zmian w `domain/`, `storage/`, `app/`, schemacie i formacie kopii.
- Wszystkie liczby z istniejących funkcji domeny (D15); `ui/` tylko składa wynik i formatuje.
- Kwoty w groszach, procenty w punktach bazowych; „dziś” z `useToday()`.
- Fixtures syntetyczne („Wpływ A”, „Wydatek B”, „Oszczędność C”).
- TDD: dane widoku → UI.

## Kryteria akceptacji

1. `npm ci && npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → kod 0; `ci.yml` zielone na SHA z pakietu; wykres w osobnym chunku (główny chunk nie rośnie o `recharts`).
2. Testy z tabeli niżej istnieją i są zielone; dotychczasowe przechodzą (zmiana tylko w otwieraniu zakładek).
3. Scenariusz ręczny na `npm run preview` w szerokości 360 px i na desktopie:
   1. Dodaj „Wpływ A”, „Wydatek B”, „Wydatek C” i „Oszczędność C”.
   2. W planie bieżącego miesiąca wpisz: Wpływ A 5000, Wydatek B 1000, Wydatek C 500, Oszczędność C 1000.
   3. W transakcjach bieżącego miesiąca dodaj: wpływ 5000 (Wpływ A), wydatek 1200 (Wydatek B), wydatek 200 (Wydatek C), oszczędność 1000 (Oszczędność C).
   4. Otwórz „Pulpit”, potem przełącz okres na „Cały rok”.

   Oczekiwane dla miesiąca:
   - Wpływy 5000,00 zł z planu 5000,00 zł; Wydatki 1400,00 zł z planu 1500,00 zł; saldo okresu 2600,00 zł;
   - stopa oszczędności 20% (tryb „Odłożone ÷ wpływy”);
   - Wydatek B: 120% planu, przekroczenie 200,00 zł; Wydatek C: 40%, pozostało 300,00 zł;
   - wykres wydatków ma legendę z Wydatek B i Wydatek C.

   Widok roku pokazuje te same wartości (jedyny miesiąc z danymi). Strona nie ma poziomego scrolla.

   Dowód: opis i zrzut 360 px w raporcie.

| Plik testu | Przypadek | Oczekiwane |
| ---------- | --------- | ---------- |
| `budgetDashboardData.test.ts` | dane z kryterium 3, okres miesiąca | `totals`, sumy sekcji, `complBp` 12000 / 4000, `remaining` / `excess`, `savingsRateBp` 2000 |
|  | okres roku z danymi w dwóch miesiącach | sumy z obu miesięcy, plan z całego roku |
|  | wpływ z 28. dnia przy przesunięciu od 25 | liczony w następnym miesiącu (D15) |
|  | 7 kategorii wydatków | 5 wycinków + „Pozostałe” w `OTHER_COLOR`; suma `shareBp` = 10000 |
|  | brak wpływów | `savingsRateBp: null`; sekcja wpływów pusta, ale obecna |
|  | `days` | zgodne z `periodDays` dla dziś w okresie, przed i po okresie |
|  | archiwalna kategoria z wykonaniem / bez danych | wiersz z `archived: true` / brak wiersza |
| `BudgetDashboardSection.test.tsx` | brak kategorii | komunikat o dodaniu kategorii |
|  | plan + transakcje w bieżącym miesiącu | kafelki i wiersze tabel z kwotami jak wyżej; „—” przy kategorii bez planu |
|  | zmiana okresu na „Cały rok” i rok wstecz | nagłówek okresu się zmienia; pusty rok → „Brak danych w tym okresie.” w każdej tabeli |
|  | legenda wykresu | nazwy, kwoty i udziały top kategorii |
| `BudgetScreen.test.tsx` | zakładki | kolejność „Pulpit”, „Kategorie”, „Plan”, „Transakcje”, „Ustawienia”; aktywny „Pulpit” |

## Review Focus

- Zgodność liczb z T11 (brak własnej arytmetyki w `ui/` poza złożeniem wyników) i z datą efektywną.
- Dostępność: tabele z `caption` i nagłówkami, legenda tekstowa zamiast samego koloru, wykres `aria-hidden`.
- Wydajność: wykres leniwie, `buildBudgetDashboard` w `useMemo`.
- 360 px: kafelki, tabele w `wrapperze`, brak poziomego scrolla strony.
