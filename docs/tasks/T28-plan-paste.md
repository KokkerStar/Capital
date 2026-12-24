# T28 — Wklejanie planu z dowolnej tabeli

## Status

`approved` · Człowiek wybrał wariant „Wklejanie tabeli (Ctrl+C, Ctrl+V)” 2026-12-24. `done` po merge'u PR z tym plikiem.

## Cel

Każdy użytkownik przenosi plan z własnego arkusza, niezależnie od jego układu, kopiując nazwy i kwoty.

## Kontekst

- `PLAN.md` §8: D30, **D31**. Podgląd, kopia JSON i zapis są wspólne z T27.
- Excel i Arkusze Google wstawiają do schowka tekst rozdzielony tabulatorami, z kwotami tak, jak są wyświetlane.

## Zachowanie

| Wklejona tabela | Wynik |
| --------------- | ----- |
| Same nazwy i kwoty | użytkownik wybiera grupę i miesiąc pierwszej kolumny; kolejne kolumny to kolejne miesiące, do grudnia |
| Nagłówek z miesiącami | miesiące z nagłówka, pytanie tylko o grupę |
| Nagłówek z miesiącami i wiersze „Wpływy”, „Wydatki”, „Oszczędności” | bez pytań; wiersz z samą grupą zaczyna sekcję |
| Miesiące w wierszach, kategorie w kolumnach | tabela jest obracana |
| Pusta kolumna lub notatka przed kwotami | pomijana |
| Ostatnia kolumna równa sumie poprzednich | pomijana jako suma |
| `1 125,00 zł`, `1,125`, `1.125,50` | separator przed dokładnie trzema cyframi oddziela tysiące |
| `(475)`, `-20` | kwota ujemna: pomijana i wypisana z numerem wklejonego wiersza |
| Brak kolumny z nazwami | komunikat, co skopiować |

Podgląd (także dla pliku z T27) pokazuje kwoty w miesiącach i sumy grup, żeby dało się je porównać z arkuszem.

## Pliki

```
src/domain/import/pastedPlan.ts (nowy), plan.ts, csv.ts, src/domain/index.ts
src/ui/BudgetPlanPaste.tsx (nowy), BudgetPlanImport.tsx, BudgetImportSection.tsx
src/ui/budgetImportData.ts, texts.ts, styles.css
testy obok zmienianych plików; PLAN.md; status T27
```

## Ograniczenia

- Storage, schemat i format kopii bez zmian. Bez nowych zależności. Fixtures syntetyczne.
- Wklejony tekst nie jest nigdzie zapisywany ani wysyłany.

## Kryteria akceptacji

1. lint, format:check, typecheck, test, build → 0; CI zielone.
2. Prawdziwe Ctrl+V w przeglądarce: tabela z samymi nazwami i kwotami oraz cały arkusz dają w Planie te same sumy co źródło.
3. 360 px: strona bez poziomego przewijania, tabela podglądu przewija się w swoim kontenerze.
