# T32 — Rozwijane listy i kopia zapasowa pod kołem zębatym

## Status

`done` · PR #59 zmergowany 2026-12-24 · zlecone wprost przez Człowieka 2026-12-24, specyfikacja i wdrożenie w jednym PR (decyzja D34).

## Cel

Rozwinięte listy wyglądają jak reszta aplikacji w obu motywach. „Kopia zapasowa” nie zajmuje miejsca w głównej nawigacji.

## Kontekst

Rozwinięcie natywnego `<select>` rysował system: kanciasta, szara lista z niebieskim paskiem. Kopia dotyczy całej aplikacji i jest używana rzadko, a zajmowała jedną z czterech pozycji nawigacji.

## Pliki

- `src/ui/styles.css`, `src/ui/App.tsx` (+ test), `src/ui/icons.tsx`
- `PLAN.md`, `docs/tasks/T31-budget-start-year-limit.md` (status)

## Ograniczenia

- Zostaje natywny `<select>`: obsługa klawiatury i czytników ekranu bez własnego kodu, bez nowych zależności.
- Przeglądarka bez `appearance: base-select` pokazuje listę systemową, w pełni działającą.
- Ekran kopii bez zmian funkcji.

## Kryteria akceptacji

1. Wszystkie listy aplikacji mają zaokrąglone rozwinięcie w kolorach motywu i znacznik przy wybranej pozycji.
2. Lista działa myszą i klawiaturą, a długie nazwy nie rozpychają pola przy 360 px.
3. Główna nawigacja ma trzy pozycje; koło zębate z nazwą „Kopia zapasowa” otwiera ekran kopii i jest wtedy wyróżnione.
4. Gdy baza jest nowsza niż aplikacja, koło zębate jest ukryte razem z nawigacją.
