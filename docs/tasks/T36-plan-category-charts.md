# T36 — Pierścienie z planem, dopóki nie ma transakcji

## Status

`approved` · zaakceptowane przez Człowieka 2026-12-24. Wdrożenie w tym samym PR.

## Cel

Karta kategorii na głównym Pulpicie i w „Budżet → Pulpit” nie jest ukryta, gdy jest plan, a nie ma jeszcze transakcji.

## Kontekst

- `PLAN.md` §8: D36, D37, **D38**; [T34](T34-budget-charts.md), [T35](T35-main-dashboard-budget-charts.md).

## Zachowanie

| Wybrany okres | Karta kategorii |
| ------------- | --------------- |
| co najmniej jedna transakcja | wykonanie, jak dotąd |
| bez transakcji, z planem | podział planu; nagłówki „Wpływy · Plan” itd. i podpis „Podział planu. Po pierwszej transakcji pojawi się tu wykonanie.” |
| bez transakcji i bez planu | ukryta |

Rodzaj bez planu ma „Brak danych w tym okresie.”. Karta nigdy nie łączy planu z wykonaniem.

## Pliki

```
src/ui/budgetDashboardData.ts, BudgetCategoriesCard.tsx, texts.ts
src/ui/BudgetDashboardSection.tsx, DashboardBudgetCharts.tsx
testy obok zmienianych plików; PLAN.md; status T35
```

## Kryteria akceptacji

1. lint, format:check, typecheck, test, build → 0; CI zielone.
2. Suma wycinków planu = plan rodzaju w okresie; pierwsza transakcja w okresie przełącza kartę na wykonanie (testy).
3. 360 i 1280 px: 0 px poziomego przewijania strony, brak błędów konsoli.
