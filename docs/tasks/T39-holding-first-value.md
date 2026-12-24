# T39 — Pole „Wartość” przy dodawaniu pozycji

## Status

`approved` · zlecone przez Człowieka 2026-12-24. Wdrożenie w tym samym PR.

## Cel

Pozycję i jej pierwszą wycenę można dodać jednym formularzem.

## Kontekst

- `PLAN.md` §8: D3, D6, **D41**; ekran [T05](T05-classes-holdings-ui.md), wyceny [T06](T06-valuations-ui.md).

## Zachowanie

| Pole „Wartość” | Wynik |
| -------------- | ----- |
| puste | sama pozycja, „Brak wyceny”, jak dotąd |
| poprawna kwota (też 0 i ujemna) | pozycja i wycena z dzisiejszą datą, w jednej transakcji |
| błędna kwota | komunikat przy polu, nic nie jest zapisane, wpisane dane zostają |

Edycja pozycji nie ma tego pola.

## Pliki

```
src/storage/repositories.ts, index.ts
src/app/capitalService.ts, index.ts
src/ui/HoldingForm.tsx, AssetClassItem.tsx, texts.ts, styles.css
testy obok zmienianych plików; PLAN.md
```

## Kryteria akceptacji

1. lint, format:check, typecheck, test, build → 0; CI zielone.
2. Błąd zapisu wyceny nie zostawia pozycji bez wyceny (test storage).
3. 360 i 1280 px: 0 px poziomego przewijania strony, brak błędów konsoli.
