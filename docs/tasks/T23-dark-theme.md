# T23 — Motyw ciemny i przełącznik jasny/ciemny

## Status

done (2026-12-24). Zlecone wprost przez Człowieka: „pozmieniaj coś, żeby było coś w tym stylu, dodaj opcję jasny / ciemny” (ze zrzutem ciemnego pulpitu).

## Cel

Użytkownik wybiera motyw jasny albo ciemny przełącznikiem w nagłówku. Wybór zostaje na urządzeniu, a pierwsze wejście bierze motyw z ustawień systemu. Ciemny motyw wygląda jak na zrzucie: granatowe tło z poświatą, karty z cienką jasną krawędzią, kompaktowy pasek z logo, nawigacją i przełącznikiem.

## Kontekst

- T22 (`docs/tasks/T22-apple-design.md`), D25; `PLAN.md` → D26.
- Skill `dataviz`: tryb ciemny ma własne stopnie palety, zwalidowane na ciemnej powierzchni.

## Kontrakty

- `src/app/theme.ts`: `Theme = 'light' | 'dark'`, `THEME_STORAGE_KEY = 'capital-theme'`, `readStoredTheme`, `storeTheme`, `resolveInitialTheme(stored, prefersDark)`, `applyTheme(theme, doc)` (ustawia `data-theme` na `<html>` i `<meta name="theme-color">`), hook `useTheme()`.
- `index.html`: skrypt inline ustawia `data-theme` przed pierwszym malowaniem.
- `sliceFill(color)` w `budgetDashboardData.ts`: slot palety → `var(--chart-N, #hex)`.

## Pliki

- `src/app/theme.ts`, `src/app/theme.test.ts`, `src/app/index.ts`
- `src/ui/ThemeToggle.tsx`, `src/ui/ThemeToggle.test.tsx`, `src/ui/App.tsx`, `src/ui/texts.ts`
- `src/ui/budgetDashboardData.ts` (+ test), `src/ui/BudgetDonutChart.tsx`, `src/ui/BudgetDashboardSection.tsx`
- `src/ui/styles.css`, `src/ui/BudgetScreen.test.tsx` (zakres zapytania do grupy zakładek)
- `index.html`, `pwa.config.ts` (kolor motywu `#f5f5f7`)
- `docs/tasks/T23-dark-theme.md`, `PLAN.md` (D26)

## Ograniczenia

- Preferencja motywu w `localStorage` (ustawienie urządzenia, nie dane użytkownika; nie trafia do kopii JSON).
- Bez zewnętrznych fontów i zasobów. Kontrast tekstu ≥ WCAG AA w obu motywach.
- Kolory klas aktywów wybiera użytkownik i zostają bez zmian.

## Kryteria akceptacji

- lint, format:check, typecheck, test, build zielone.
- E2E: system ciemny bez zapisanego wyboru → motyw ciemny; klik „Motyw jasny” → jasny i zapis; po przeładowaniu dalej jasny.
- 360 i 1280 px w obu motywach: 0 px poziomego przepełnienia, brak błędów konsoli i żądań zewnętrznych.
- Paleta ciemna slotów 1–5 przechodzi `validate_palette.js --mode dark --surface #131c2b`.
