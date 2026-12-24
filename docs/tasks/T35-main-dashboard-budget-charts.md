# T35 — Wykresy budżetu na głównym Pulpicie

## Status

`approved` · zlecone wprost przez Człowieka 2026-12-24. Wdrożenie w tym samym PR.

## Cel

Główny „Pulpit” pokazuje pod wykresem kapitału te same wykresy budżetu, które T34 dodało w „Budżet → Pulpit”.

## Kontekst

- `PLAN.md` §8: D33, D36, **D37**; [T34](T34-budget-charts.md).

## Zachowanie

- Pod kapitałem (i listą „Poza wykresem”): słupki wykonania i planu, niżej pierścienie kategorii.
- Okres: cały bieżący rok albo rok startowy, gdy jest późniejszy. Bez wyboru okresu; miesiące są w „Budżecie”.
- Tytuły zaczynają się od „Budżet:”, żeby nie mylić ich z kapitałem.
- Bez planu i transakcji nie ma słupków, bez transakcji nie ma pierścieni. Działa też bez wycen kapitału.

## Pliki

```
src/ui/DashboardBudgetCharts.tsx (nowy), DashboardScreen.tsx
src/ui/BudgetMonthsCard.tsx, BudgetCategoriesCard.tsx (tytuł jako parametr)
src/ui/texts.ts, styles.css, BudgetDashboardSection.test.tsx
PLAN.md; status T34
```

## Ograniczenia

- Te same komponenty i `buildBudgetDashboard`, bez drugiego liczenia. Bez zmian w `domain/`, `storage/`, `app/`.

## Kryteria akceptacji

1. lint, format:check, typecheck, test, build → 0; CI zielone.
2. Liczby zgodne z „Budżet → Pulpit → Cały rok”.
3. 360 i 1280 px, oba motywy: 0 px poziomego przewijania strony, brak błędów konsoli.
