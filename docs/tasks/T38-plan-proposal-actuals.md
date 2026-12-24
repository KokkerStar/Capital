# T38 — Propozycja planu z faktycznego wykonania

## Status

`approved` · zlecone przez Człowieka 2026-12-24. Wdrożenie w tym samym PR; zasada dla niepełnego roku (D40) do potwierdzenia przy merge'u.

## Cel

W panelu „Zaproponuj plan na {R+1}” użytkownik wybiera, czy procenty liczą się od planu, czy od wykonania roku R.

## Kontekst

- `PLAN.md` §8: D15, D35, **D40**; [T33](T33-plan-proposal.md) (procenty, korekty kategorii, „Zastąp”, zapis — bez zmian).

## Zachowanie

| Miesiąc roku R | Kwoty w propozycji z wykonania |
| -------------- | ------------------------------ |
| zakończony, z co najmniej jedną transakcją | suma transakcji każdej kategorii; kategoria bez transakcji nie dostaje kwoty, nawet gdy miała plan |
| bieżący, przyszły albo bez transakcji | plan tego miesiąca |
| bez wykonania i bez planu | pusty |

| Przypadek | Wynik |
| --------- | ----- |
| Są obie podstawy | przełącznik „Plan / Wykonanie”, na start „Plan” |
| Jest tylko jedna | panel używa jej bez przełącznika; bez wykonania podpowiedź, kiedy się pojawi |
| Wybrane „Wykonanie” | nad tabelą lista miesięcy: z wykonania, z planu, puste |
| Rok R bez planu, z zakończonym miesiącem z transakcjami | przycisk propozycji jest widoczny |
| Późne wpływy (przesunięcie w ustawieniach) | liczą się w miesiącu, do którego są przesunięte; sam taki wpływ nie oznacza miesiąca jako wykonanego |
| Zmiana podstawy | wpisane procenty zostają; pole kategorii bez kwot znika i nie blokuje zapisu |

Poza zakresem: średnia z miesięcy, prognoza trendu, wybór pojedynczych miesięcy.

## Kontrakty

```ts
// src/domain/budget/actualSource.ts — czysta funkcja, bieżący miesiąc jako parametr
export function buildActualPlanSource(input: {
  year: number;
  currentMonth: IsoMonth;
  planEntries: readonly BudgetPlanEntry[];
  transactions: readonly Transaction[];
  shift: BudgetSettings['lateIncomeShift'];
}): ActualPlanSource; // amounts, actualMonths, planMonths, emptyMonths
```

`buildPlanProposal` przyjmuje jako `sourceEntries` dowolne `PlanProposalAmount[]`.

## Pliki

```
src/domain/budget/actualSource.ts (nowy), proposal.ts, src/domain/index.ts
src/ui/BudgetPlanProposal.tsx, BudgetPlanSection.tsx, budgetPlanProposalData.ts, texts.ts, styles.css
testy obok zmienianych plików; PLAN.md
```

## Kryteria akceptacji

1. lint, format:check, typecheck, test, build → 0; CI zielone.
2. Testy domeny: zakończony miesiąc z transakcjami = suma transakcji; bieżący i pusty = plan; grudzień minionego roku liczy się z wykonania; przesunięty wpływ trafia do właściwego miesiąca.
3. Plan R+1 po zapisie jest równy podglądowi; rok R bez zmian.
4. 360 i 1280 px: 0 px poziomego przewijania strony, brak błędów konsoli.
