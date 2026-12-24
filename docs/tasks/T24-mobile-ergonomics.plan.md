# T24 — plan wdrożenia

Spec: [`T24-mobile-ergonomics.md`](T24-mobile-ergonomics.md) (kontrakty, tabela testów, pomiary docelowe). Gałąź `t24-mobile-ergonomics` od świeżego `main`. Każdy krok: czerwony test → kod → `npx vitest run <plik>` i `npm run typecheck` zielone → jeden commit `feat(t24): …`.

## Mapa plików

| Plik | Odpowiedzialność |
| ---- | ---------------- |
| `src/ui/icons.tsx`, `src/ui/IconButton.tsx` | pięć ikon SVG i przycisk ikonowy |
| `src/ui/App.tsx`, `index.html` | skróty etykiet nawigacji, `viewport-fit=cover` |
| `src/ui/BudgetScreen.tsx` | przewijany pasek zakładek |
| `src/ui/BudgetPlanSection.tsx`, `PlanCell.tsx` | jedna tabela planu, start na bieżącym miesiącu, szerokość pola |
| `src/ui/BudgetDashboardSection.tsx` | regiony tabel, pasek okresu |
| `src/ui/styles.css` | sekcja „T24” na końcu pliku; reguły mobilne w `@media (max-width: 600px)` |

## Kroki

1. **`Icon` i `IconButton`.** Test: `getByRole('button', { name: 'Zmień nazwę: Wydatek A' })` ma `title="Zmień nazwę"`, `type="button"` i SVG z `aria-hidden="true"`; klik woła `onClick`, a przy `disabled` nie; `ref` wskazuje przycisk. CSS: `.btn-icon` 36 × 44 px, ikona 20 px, `:active` jak `.btn`. **Gotowe, gdy:** `IconButton.test.tsx` zielony.

2. **Ikonki w listach.** Zamień przyciski z tabeli ikon na `IconButton`, zachowując `aria-label` i istniejące `ref` (fokus w `HoldingItem`, `AssetClassItem`, `ValuationsPanel`). W `BudgetCategoriesSection`:
   - linia powiązania staje się przyciskiem z `aria-label` „Powiąż z kapitałem: {nazwa}”, przycisk „Powiąż” znika;
   - po `moveBudgetCategory`, gdy użyta strzałka jest `disabled`, efekt przenosi fokus na drugą strzałkę wiersza.

   **Gotowe, gdy:** testy fokusu i linii powiązania zielone, a testy `ClassesScreen` i `ValuationsPanel` przechodzą bez zmiany zapytań.

3. **Nawigacja i zakładki.** `App.tsx`: `aria-label` z pełną nazwą, w środku skrót i `<span className="nav-label-rest">` z resztą. `BudgetScreen`: po zmianie zakładki `button.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })`. CSS mobilny:
   - `.app-nav`: siatka 4 równych kolumn;
   - wiersz logo o wysokości `2.75rem`, `.app-header { top: calc(-1 * …) }` równe wysokości tego wiersza z paddingiem;
   - `.budget-tabs`: `nowrap`, `overflow-x: auto`, `width: 100%`;
   - tytuł ekranu Budżetu ukryty wizualnie osobną klasą.

   **Gotowe, gdy:** `App.test.tsx` i `BudgetScreen.test.tsx` zielone.

4. **Dół ekranu i pola.** `index.html` i paddingi `.app` / `.app-header` ze specyfikacji; `font-size: 16px` pól na mobile. **Gotowe, gdy:** build zielony, test manifestu bez zmian.

5. **Jedna tabela planu.** Najpierw zmień sześć zapytań na `getByRole('rowgroup', { name })` i dodaj test jednej tabeli „Plan 2026” z czterema grupami. Potem `BudgetPlanSection`: `<caption>`, cztery `<tbody aria-labelledby>`, wiersz nagłówkowy grupy z miesiącami. Ustawienie `scrollLeft` w `useLayoutEffect` zależnym tylko od `year` i gotowości danych: `offsetLeft` kolumny miesiąca minus szerokość kolumny nazwy. `PlanCell`: szerokość w `style` wg wzoru ze specyfikacji. **Gotowe, gdy:** `BudgetPlanSection.test.tsx` zielony, asercje kwot bez zmian.

6. **Pulpit, podsumowania, transakcje.** Regiony tabel (`role`, `tabIndex`, `aria-label`), jednakowe szerokości kolumn, karta podsumowania z wierszami, pasek okresu. Wiersz transakcji: siatka tekst / kwota / ikonki. Potwierdzenie usunięcia w osobnym wierszu na pełną szerokość. **Gotowe, gdy:** testy pulpitu i transakcji zielone.

7. **Weryfikacja.** Komplet komend z kryterium 1, potem skrypt Playwright poza repo (`/tmp`) z pomiarami z kryterium 3 i widokiem 1280 px. Przed E2E zawsze `npm run build`, bo `preview` serwuje `dist`. **Gotowe, gdy:** każdy pomiar mieści się w kolumnie „Cel”, a tabela wyników i zrzuty są w raporcie.

## Review Focus

- Skok przewijania planu po zapisie komórki albo odświeżeniu danych: test E2E zapisuje komórkę w grudniu i porównuje `scrollLeft` przed i po.
- Fokus klawiaturą (Tab) w polu planu pod przyklejoną kolumną: pole w całości widoczne.
- `top` nagłówka przy tekście 200%: wiersz logo może urosnąć, nawigacja nadal cała widoczna.
- Miesiąc w innym roku niż bieżący: start na styczniu, a powrót do bieżącego roku na bieżącym miesiącu.
