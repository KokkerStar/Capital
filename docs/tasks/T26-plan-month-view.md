# T26 — Plan: widok miesiąca i roku, domknięcia na 360 px

## Status

`approved` · zlecone wprost przez Człowieka 2026-12-24 („Popraw wygląd sekcji Plan…”). `done` po merge'u PR z tym plikiem.

## Cel

Na telefonie plan otwiera się na bieżącym miesiącu i jest czytelny bez przewijania w bok, a pełny rok zostaje o jedno dotknięcie dalej. Zakładki i kwoty nie są ucinane na 360 px.

## Kontekst

- `PLAN.md` §8: D18 (zapis komórek), D27 (układ mobilny), **D29**.
- Pomiar na `eb17601`, 360 px: pasek zakładek ucięty na krawędzi, w tabeli roku i na Pulpicie druga kolumna ucięta w połowie kwoty, „Do rozdysponowania” w dwóch liniach.

## Zmiany na 360 px

| Miejsce | Było | Jest |
| ------- | ---- | ---- |
| Plan, start | cały rok z polami | bieżący miesiąc, podgląd bez ramek; strzałki zmieniają miesiąc |
| Plan, przełączniki | brak | „Miesiąc / Cały rok” i „Podgląd / Edycja” (`BudgetPlanSection.tsx`) |
| Plan, miesiąc | — | dwie kolumny na całą szerokość (`.plan-month`), „Do rozdysponowania” w jednej linii |
| Plan (rok), tabele Pulpitu | kolumny ucięte na krawędzi | obok nazw równo dwie kolumny, przewijanie staje na krawędzi kolumny (`scroll-snap`, `100cqw`) |
| Zakładki Budżetu | przewijane, ucięte litery | wszystkie sześć w widoku; „Ustawienia” jako ikonka z `aria-label` i `title` |
| Kategorie | „Bez powiązania z kapitałem” zawijane | „Bez powiązania” w jednej linii; układ ikonek bez zmian |
| Dół strony | `5rem` + safe-area | `7rem` + safe-area na każdym ekranie |

## Zachowanie

- Zakres i tryb nie są zapamiętywane: wejście w Plan zawsze zaczyna od bieżącego miesiąca w podglądzie.
- Przejście Miesiąc → Cały rok ustawia tabelę na oglądanym miesiącu. Strzałki w widoku roku zmieniają rok, a miesiąc zostaje.
- Zarchiwizowana kategoria jest w widoku miesiąca tylko wtedy, gdy ma w nim wpis.

## Pliki

```
src/ui/BudgetPlanSection.tsx, PlanCell.tsx, BudgetScreen.tsx, icons.tsx, texts.ts, styles.css
src/ui/BudgetPlanSection.test.tsx, BudgetScreen.test.tsx, BudgetDashboardSection.test.tsx
PLAN.md, docs/tasks/T25-delete-items.md (status), docs/tasks/T26-plan-month-view.md
```

## Ograniczenia

- Bez zmian domeny, storage i układu „Klasy i pozycje” (tylko wspólny dolny margines).
- Kwoty szersze niż połowa miejsca obok nazw (np. miliony) nadal wystają w widoku roku i trzeba je przewinąć.

## Kryteria akceptacji

1. lint, format:check, typecheck, test, build → 0; CI zielone.
2. Playwright 360 × 740, oba motywy, kwoty do 160 000 zł: 0 uciętych kwot w spoczynku w widokach miesiąca i roku (podgląd i edycja), 0 px nadmiaru paska zakładek i strony, brak błędów konsoli.
