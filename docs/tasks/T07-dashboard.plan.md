# T07 — Plan wdrożenia: pulpit kapitału

> Dla Budowniczego. Specyfikacja (kontrakty, tabela testów, kryteria) jest w [`T07-dashboard.md`](T07-dashboard.md); ten plan ustala tylko kolejność i warunki ukończenia kroków. Każdy krok: najpierw czerwony test, potem kod, potem `npm test` zielone. Jeden commit na krok (`feat(t07): …`).

**Cel:** pulpit z kapitałem netto, datą, wykresem pierścieniowym i legendą; udziały wg D11.

**Gałąź:** `t07-dashboard` od świeżego `main`.

## Mapa plików

| Warstwa | Plik | Odpowiedzialność |
| ------- | ---- | ---------------- |
| domain | `capital/portfolio.ts` | `chartValueMinor`, udział klasy = suma udziałów pozycji (D11) |
| domain | `shared/percent.ts` | `formatShareBp` |
| app | `capitalService.ts`, `CapitalProvider.tsx` | `getSettings`, `usePortfolioSnapshot` (1 zapytanie o wyceny) |
| ui | `dashboardData.ts` | `toAllocationRows` (czyste mapowanie) |
| ui | `AllocationChart.tsx` | jedyne miejsce z Recharts |
| ui | `DashboardScreen.tsx`, `App.tsx` | pulpit, nawigacja, stany puste |

## Kroki

### 1. Domena: D11 w `buildPortfolioSnapshot`

- Testy z tabeli spec dla `portfolio.test.ts` (w tym niezmiennik: klasa = suma pozycji, suma klas ∈ {0, 10000}).
- Usuń osobny `apportion` dla klas; `shareBp` klasy = suma `shareBp` jej pozycji; dodaj `chartValueMinor`; `inChart = chartValueMinor > 0`.
- Istniejące testy dostosuj tylko tam, gdzie zmienia je D11; wypisz je w raporcie.
- **Gotowe, gdy:** `npx vitest run src/domain` zielone.

### 2. Domena: `formatShareBp`

- Testy z tabeli spec; implementacja przez `Intl.NumberFormat(locale, { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 })` na `shareBp / 10000`. Eksport z `src/domain/index.ts`.
- **Gotowe, gdy:** `percent.test.ts` zielone.

### 3. App: `getSettings` i `usePortfolioSnapshot`

- `getSettings` w serwisie (rzuca `Error`, gdy brak rekordu) i w opakowaniu providera bez `bump`.
- Hook: na każdą wartość `version` równolegle `listAssetClasses({ includeArchived: true })`, `listHoldings({ includeArchived: true })`, `listValuations()`, `getSettings()`; potem `buildPortfolioSnapshot`. Ignoruj wynik po odmontowaniu lub zmianie `version` (flaga `cancelled`, jak w istniejących hookach).
- Testy: re-render po `addValuation`; spy: `listValuations` 1 raz bez argumentów na jedno ładowanie.
- **Gotowe, gdy:** testy `src/app` zielone.

### 4. Zależność i mapowanie

- `npm install recharts@^3.11` (zmienia tylko `package.json` i `package-lock.json`).
- `dashboardData.ts` + test z tabeli spec.
- **Gotowe, gdy:** `dashboardData.test.ts` zielone, `npm run typecheck` zielone.

### 5. UI: wykres i pulpit

- `AllocationChart.tsx`: props `rows: AllocationRow[]`; `PieChart` 240×240, `Pie` z `dataKey="chartValueMinor"`, `innerRadius`/`outerRadius`, `isAnimationActive={false}`, `Cell` z `fill={row.color}`; kontener `aria-hidden="true"`. W jsdom wykres może nie narysować SVG: testy sprawdzają legendę, nie wycinki.
- `DashboardScreen.tsx`: sekcje wg spec (suma, data, radiogroup, wykres + tabela, „Poza wykresem”, stan pusty z przyciskiem). Prop `onGoToClasses: () => void`.
- `App.tsx`: `nav` z „Pulpit” / „Klasy i pozycje”, `aria-current="page"`, domyślnie pulpit.
- Teksty w `texts.ts`, style w `styles.css`.
- Testy `DashboardScreen.test.tsx` z tabeli spec; `App.test.tsx`: istniejące testy, które oczekiwały ekranu klas od razu, najpierw klikają „Klasy i pozycje”.
- **Gotowe, gdy:** `npm test` zielone w całości.

### 6. Weryfikacja końcowa

- `npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → 0; brak ostrzeżeń workboxa o pominiętych plikach.
- `grep -rn "from 'recharts'" src | grep -v src/ui/AllocationChart.tsx` → pusto.
- Scenariusz ręczny z kryterium 4 na `npm run preview`; w raporcie rozmiar `dist/assets/*.js` (gzip).
- **Gotowe, gdy:** PR z raportem i pakietem przekazania, CI zielone.

## Review Focus

Jak w specyfikacji: D11 (niezmiennik udziałów), jedno zapytanie o wyceny, Recharts tylko w jednym pliku, rozmiar bundla i precache.
