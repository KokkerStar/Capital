# T37 — Wykres kapitału w czasie

## Status

`approved` · zlecone wprost przez Człowieka 2026-12-24. Wdrożenie w tym samym PR.

## Cel

Główny „Pulpit” pokazuje, jak zmieniał się kapitał netto, licząc z zapisanej historii wycen.

## Kontekst

- `PLAN.md` §8: D3, D6, D32 (wykres był wtedy odłożony), **D39**.

## Zachowanie

- Karta „Kapitał w czasie” pod kołowym wykresem alokacji, nad listą „Poza wykresem”.
- Jeden punkt na każdy dzień z wyceną. Pozycja liczy się od swojej pierwszej wyceny, a między wycenami zachowuje ostatnią wartość. Wartości ujemne pomniejszają kapitał.
- Liczą się te same pozycje co w kapitale netto (bez zarchiwizowanych), więc ostatni punkt = kwota na górze Pulpitu. Zarchiwizowanie pozycji usuwa ją także z przeszłości wykresu.
- Cała historia, bez wyboru zakresu. Oś kwot nie musi zaczynać się od zera, ale obejmuje co najmniej 2% wartości, żeby drobna zmiana nie wyglądała jak skok.
- Dymek: kwota i data. Te same dane w tabeli dla czytników ekranu.

| Wyceny | Karta |
| ------ | ----- |
| brak | ukryta |
| z jednego dnia | podpowiedź „Wykres pojawi się, gdy dodasz wyceny z co najmniej dwóch różnych dni.” |
| z dwóch lub więcej dni | wykres liniowy |

## Pliki

```
src/domain/capital/history.ts (+ test), src/domain/index.ts
src/app/CapitalProvider.tsx
src/ui/capitalHistoryData.ts (+ test), CapitalHistoryCard.tsx, CapitalHistoryChart.tsx
src/ui/DashboardScreen.tsx (+ test), texts.ts, styles.css
PLAN.md; status T36
```

## Ograniczenia

- Bez zmian schematu i kopii, bez nowych bibliotek.
- Wzrost po dodaniu nowej pozycji to także wpłata, nie tylko zysk; wykres ich nie rozróżnia.

## Kryteria akceptacji

1. lint, format:check, typecheck, test, build → 0; CI zielone.
2. Ostatni punkt = kapitał netto, także z pozycjami ujemnymi i zarchiwizowanymi (testy).
3. 360 i 1280 px, oba motywy: 0 px poziomego przewijania strony, brak błędów konsoli.
