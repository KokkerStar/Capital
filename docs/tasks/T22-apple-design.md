# T22 — Wygląd zgodny z zasadami apple-design

## Status

done (2026-12-24). Zlecone wprost przez Człowieka: „zmień wygląd naszej aplikacji zgodnie z skillem apple-design”.

## Cel

Aplikacja wygląda i reaguje jak natywna aplikacja Apple: spokojna paleta, hierarchia z typografii, miękkie powierzchnie, natychmiastowa reakcja na naciśnięcie. Zmiana dotyczy wyłącznie warstwy wizualnej.

## Kontekst

- Skill `apple-design` (emilkowalski/skills): reakcja przy naciśnięciu, materiały i głębia, tracking zależny od rozmiaru, `prefers-reduced-motion` / `-transparency` / `contrast`.
- `PLAN.md` → D25.

## Pliki

- `src/ui/styles.css` (zmienne `:root` i warstwa „T22” na końcu pliku)
- `docs/tasks/T22-apple-design.md`, `PLAN.md` (D25)

## Ograniczenia

- Bez zmian w JSX, tekstach, logice i testach; bez nowych zależności i zewnętrznych fontów (font systemowy).
- Kontrast tekstu ≥ WCAG AA; widoczny focus dla klawiatury.
- 360 px bez poziomego przewijania; wszystkie zakładki widoczne bez przewijania.

## Kryteria akceptacji

- `npm run lint`, `format:check`, `typecheck`, `test`, `build` zielone.
- E2E 360 i 1280 px: import, pulpit budżetu, transakcje, klasy i pulpit działają jak przed zmianą; 0 px poziomego przepełnienia.
- `:active` przycisków i zakładek skaluje do 0,97 w 100 ms; przy `prefers-reduced-motion: reduce` bez skalowania.
- Nawigacja główna jest przyklejona u góry, półprzezroczysta z rozmyciem; przy `prefers-reduced-transparency` i `prefers-contrast: more` ma pełne tło.
