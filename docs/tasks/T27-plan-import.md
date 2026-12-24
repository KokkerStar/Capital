# T27 — Import planu rocznego z Excela

## Status

`approved` · zlecone przez Człowieka 2026-12-24 („Dodaj” na pytanie o import planu). `done` po merge'u PR z tym plikiem.

## Cel

Użytkownik wczytuje gotowy plan roczny z arkusza zamiast przepisywać go ręcznie.

## Kontekst

- `PLAN.md` §5 (układ „Budget Planning”), §8: D16, D18, D22–D24, **D30**.
- Import transakcji (T18–T21) czyta plik; T27 korzysta z tego samego odczytu.

## Układ arkusza

- Sekcja zaczyna się wierszem, w którym jest rodzaj (np. `Income`, `Wydatki`) i na prawo od niego co najmniej 3 miesiące: daty albo nazwy po polsku lub angielsku.
- Pod nim kategorie; sekcję kończy `Total` / `Razem` / `Suma`. Kolumny inne niż miesiące (sumy) są ignorowane.
- Wiersze szablonu „Enter … Category…” i wiersze bez nazwy i kwot są pomijane.

## Zachowanie

| Przypadek | Wynik |
| --------- | ----- |
| Plik z transakcjami i planem | przełącznik „Transakcje / Plan roczny”; arkusz można też wybrać z listy |
| Kilka lat w pliku | wybór roku spośród lat z kwotami, domyślnie bieżący |
| Nagłówki bez roku | rok wybiera użytkownik |
| Kategoria istnieje (rodzaj i nazwa, bez wielkości liter) | kwoty trafiają do niej; zarchiwizowana nie jest używana, powstaje nowa |
| Kategoria bez kwot | tworzona, chyba że zaznaczono „Pomiń kategorie bez kwot” |
| Pusta komórka, `-`, 0 | plan w aplikacji bez zmian |
| Kwota już wpisana w aplikacji | zastępowana; podgląd podaje, ile kwot się zmieni |
| Ułamek grosza z formuły | zaokrąglany do grosza |
| Kwota ujemna, błąd formuły, kwoty bez nazwy | pomijane i wypisane z numerem wiersza |
| Powtórzona nazwa w sekcji | kwoty się sumują |
| Błąd zapisu | baza bez zmian (jedna transakcja) |

## Pliki

```
src/domain/import/plan.ts (nowy), src/domain/index.ts
src/storage/planImport.ts (nowy), src/storage/index.ts
src/app/capitalService.ts, CapitalProvider.tsx, index.ts
src/ui/BudgetPlanImport.tsx (nowy), Segmented.tsx (wydzielony z BudgetPlanSection.tsx)
src/ui/BudgetImportSection.tsx, budgetImportData.ts, texts.ts, styles.css
testy obok zmienianych plików; PLAN.md; status T26
```

## Ograniczenia

- Schemat IndexedDB i format kopii bez zmian. Bez nowych zależności. Fixtures syntetyczne.

## Kryteria akceptacji

1. lint, format:check, typecheck, test, build → 0; CI zielone.
2. Plik w układzie szablonu, wczytany w przeglądarce przez Web Workera, daje w Planie te same sumy miesięcy co arkusz.
3. 360 px: podgląd bez poziomego przewijania strony.
