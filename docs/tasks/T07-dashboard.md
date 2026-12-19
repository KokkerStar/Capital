# T07 — Pulpit kapitału: suma, wykres pierścieniowy, udziały

## Status

`approved` · zaakceptowane przez Człowieka 2026-12-19 (razem z D11) · plan: [`T07-dashboard.plan.md`](T07-dashboard.plan.md)

## Cel

Po otwarciu aplikacji użytkownik widzi pulpit: łączną wartość kapitału netto, datę ostatniej wyceny, wykres pierścieniowy alokacji i legendę z kwotami oraz udziałami w %. Przełącznikiem zmienia widok z klas na pozycje (D2). Pozycje ujemne i bez wyceny są widoczne, ale poza wykresem (D6).

## Kontekst

- [`PLAN.md`](../../PLAN.md): §6 (pusty portfel, wyceny ujemne, pozycje bez wyceny, suma udziałów 100%), §8 D1 (PLN), D2 (klasy ↔ pozycje), D4 (Recharts), D6, D7, **D11 (podstawa udziałów)**.
- Na `main`: `buildPortfolioSnapshot` i `latestValuation` (`src/domain/capital/portfolio.ts`, T03), `apportion` (T03), `getSettings` w storage (T04), `CapitalService` + hooki z `version` (T05/T06), `formatMoney`, `formatIsoDate` (T06).
- Uwagi z review, które dotyczą tego zadania:
  - T03: udziały klas liczone od wartości netto klasy, a udziały pozycji od sumy dodatnich pozycji. Przy wycenach ujemnych te podstawy się rozjeżdżają (np. +10 i −20 w jedynej klasie dają udziały klas 0%). Rozwiązuje to D11 i zmiana w domenie niżej.
  - T06: wiersze pozycji pobierają wyceny osobno. Pulpit pobiera wszystkie wyceny **jednym** zapytaniem (`listValuations()` bez filtra). Przepięcie `HoldingItem` na wspólne zapytanie i `getValuation` w storage są poza zakresem (T09).
- Poza zakresem: wykres historii w czasie, inne waluty, eksport (T08), stany błędów z T09.

## Kontrakty

### Domena

`src/domain/capital/portfolio.ts` (zmiana zgodnie z D11):

```ts
export interface ClassSlice {
  assetClassId: string;
  name: string;
  color: string;
  valueMinor: number;      // netto: suma najnowszych wycen pozycji klasy (bez zmian)
  chartValueMinor: number; // NOWE: suma dodatnich wycen pozycji klasy (podstawa wykresu)
  shareBp: number;         // ZMIANA: suma shareBp dodatnich pozycji klasy
  inChart: boolean;        // ZMIANA: chartValueMinor > 0
  holdings: HoldingSlice[];
}
```

- `HoldingSlice`, `PortfolioSnapshot` bez zmian. `chartTotalMinor` = suma dodatnich pozycji (jak dziś).
- Udziały pozycji: `apportion` dodatnich pozycji na 10000 (jak dziś). Udział klasy: suma udziałów jej pozycji, bez osobnego `apportion` dla klas. Dzięki temu suma udziałów klas = suma udziałów pozycji = 10000, a każda klasa = suma swoich pozycji.

`src/domain/shared/percent.ts` (nowy):

```ts
// Punkty bazowe (1/100 %) → tekst procentowy, zawsze 2 miejsca po przecinku.
export function formatShareBp(shareBp: number, locale?: string): string; // domyślnie 'pl-PL': 1234 → '12,34%'
```

Eksport z `src/domain/index.ts`.

### App

`src/app/capitalService.ts`:

```ts
interface CapitalService {
  // … bez zmian …
  getSettings(): Promise<AppSettings>; // z storage; brak rekordu → Error (seed zawsze go tworzy)
}
```

Opakowanie w `CapitalProvider` przekazuje `getSettings` bez podbijania `version`.

`src/app/CapitalProvider.tsx`:

```ts
// undefined = ładowanie. Jedno pobranie klas, pozycji i WSZYSTKICH wycen na każdą wartość `version`.
export function usePortfolioSnapshot(): PortfolioSnapshot | undefined;
```

- Waluta snapshotu = `settings.baseCurrency`.
- Liczy przez `buildPortfolioSnapshot` (aktywne klasy i pozycje filtruje domena). Wyjątek pobrania → hook zostaje `undefined` i loguje błąd przez `console.error` (komunikaty błędów: T09).
- Eksport z `src/app/index.ts`.

### UI

- **Nawigacja** (`App.tsx`): pod nagłówkiem `<nav aria-label="Widoki">` z dwoma przyciskami „Pulpit” i „Klasy i pozycje” (`aria-current="page"` na aktywnym). Domyślnie „Pulpit”. Stan w `useState` (bez routera, bez hasha).
- **Pulpit** (`DashboardScreen.tsx`):
  - Nagłówek `h2` „Pulpit”.
  - „Kapitał netto”: `formatMoney(totalMinor)`; ujemny ma klasę `value-negative`.
  - „Ostatnia wycena: {formatIsoDate}” albo „Brak wycen”.
  - Przełącznik widoku: grupa `role="radiogroup"` z etykietą „Pokaż według” i dwoma opcjami „Klas” (domyślnie) / „Pozycji” (natywne `<input type="radio">`).
  - Wykres (`AllocationChart.tsx`): Recharts `PieChart` + `Pie` z `innerRadius` (pierścień), stały rozmiar 240×240, `isAnimationActive={false}`, kontener `aria-hidden="true"` (dostępna jest legenda). Wycinki tylko dla elementów z `inChart`. Kolor: widok klas = `color` klasy; widok pozycji = kolor klasy, do której pozycja należy.
  - Legenda: tabela (`<table>` z `<caption>` „Alokacja według klas” / „Alokacja według pozycji”), kolumny: znacznik koloru + nazwa, kwota, udział. Wiersze w kolejności `order` (klasy, potem pozycje w obrębie klasy). Udział `formatShareBp(shareBp)`.
    - Widok klas: kwota = `valueMinor` (netto). Klasa z `chartValueMinor > 0` i ujemnymi pozycjami pokazuje netto, a udział z `shareBp` (D11). Klasa bez dodatnich pozycji: udział „—”.
    - Widok pozycji: tylko pozycje z `inChart`.
  - „Poza wykresem” (sekcja pokazywana tylko, gdy coś do niej trafia):
    - pozycje ujemne: nazwa, klasa, kwota z `value-negative`; podpis „Wartości ujemne pomniejszają kapitał netto, ale nie są na wykresie.”;
    - pozycje bez wyceny: „Bez wyceny: {nazwy rozdzielone przecinkami}”.
  - Stan pusty (brak pozycji z dodatnią wartością): zamiast wykresu i legendy tekst „Dodaj pozycje i ich wyceny, żeby zobaczyć alokację.” i przycisk „Przejdź do klas i pozycji” przełączający widok. Kapitał netto i sekcja „Poza wykresem” nadal widoczne.
  - Ładowanie: `role="status"` „Wczytywanie…” (istniejący tekst).
- **Mapowanie danych wykresu** w czystej funkcji `src/ui/dashboardData.ts`:

```ts
export type AllocationMode = 'classes' | 'holdings';
export interface AllocationRow { id: string; name: string; color: string; valueMinor: number; chartValueMinor: number; shareBp: number; inChart: boolean }
export function toAllocationRows(snapshot: PortfolioSnapshot, mode: AllocationMode): AllocationRow[];
```

  Dla pozycji `chartValueMinor = valueMinor`, gdy dodatnie, inaczej 0. Wykres używa `chartValueMinor` wierszy z `inChart`; legenda używa reszty pól.
- Teksty w `src/ui/texts.ts`, style w `src/ui/styles.css` (widoczny fokus na przyciskach nawigacji i radiach; tabela czytelna na 360 px).

## Pliki

Tworzone lub zmieniane (pełna lista; poza nią nic nie zmieniasz):

```
package.json, package-lock.json                     (recharts ^3.11 w dependencies)
src/domain/capital/portfolio.ts   + portfolio.test.ts
src/domain/shared/percent.ts      + percent.test.ts
src/domain/index.ts
src/app/capitalService.ts         + capitalService.test.ts
src/app/CapitalProvider.tsx       + CapitalProvider.test.tsx
src/app/index.ts
src/ui/App.tsx                    + App.test.tsx
src/ui/DashboardScreen.tsx        + DashboardScreen.test.tsx
src/ui/AllocationChart.tsx
src/ui/dashboardData.ts           + dashboardData.test.ts
src/ui/texts.ts
src/ui/styles.css
vite.config.ts                    (tylko jeśli build PWA odrzuci chunk z powodu rozmiaru; opisz w raporcie)
```

## Ograniczenia

- Jedna nowa zależność: `recharts` (najnowsza 3.x, peer React 19 OK). Żadnych innych bibliotek wykresów ani routera.
- Granice warstw bez zmian. Recharts importuje tylko `src/ui/AllocationChart.tsx`.
- Kwoty tylko przez `formatMoney`; udziały tylko przez `formatShareBp`. Bez `parseFloat` i `* 100` w `ui/` i `app/`.
- Udziały liczy wyłącznie domena (`shareBp`); UI nie przelicza procentów i nie woła `apportion`.
- TDD: najpierw domena (zmiana `portfolio.ts` z testami D11), potem `percent`, serwis/hook, mapowanie, na końcu UI.
- Repo publiczne: dane w testach i zrzutach tylko syntetyczne.

## Kryteria akceptacji

1. `npm ci && npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → kod 0; `ci.yml` zielone na SHA z pakietu.
2. Testy z tabeli niżej istnieją i są zielone; istniejące testy `portfolio.test.ts` przechodzą (zmienione tylko tam, gdzie wymaga tego D11, z opisem w raporcie).
3. `grep -rn "from 'recharts'" src | grep -v src/ui/AllocationChart.tsx` → brak wyników.
4. Ręcznie na `npm run preview`: pulpit po starcie; po dodaniu wycen w „Klasy i pozycje” i powrocie suma, data i legenda się zgadzają; przełącznik klas/pozycji działa; pozycja ujemna trafia do „Poza wykresem”. Dowód: opis i rozmiar bundla (`dist/assets/*.js`, gzip) w raporcie.

| Plik testu | Przypadek | Oczekiwane |
| ---------- | --------- | ---------- |
| `portfolio.test.ts` | klasa A: +1000 i −2000 (jedyna klasa) | A: `valueMinor −1000`, `chartValueMinor 1000`, `shareBp 10000`, `inChart true`; `totalMinor −1000`; `chartTotalMinor 1000` |
|  | A: +6000, +1500; B: +2500, −500 | A `shareBp 7500`, B `shareBp 2500`; B `valueMinor 2000`, `chartValueMinor 2500` |
|  | trzy klasy po jednej pozycji 1/1/1 | udziały pozycji sumują się do 10000; udział każdej klasy = udział jej pozycji |
|  | klasa tylko z pozycją ujemną | `chartValueMinor 0`, `shareBp 0`, `inChart false` |
|  | dla dowolnego snapshotu z testów | `sum(classes.shareBp) ∈ {0, 10000}` i każda klasa = suma `shareBp` swoich pozycji |
| `percent.test.ts` | `formatShareBp(1234)`, `(10000)`, `(0)`, `(1)`, `(3333)` | `'12,34%'`, `'100,00%'`, `'0,00%'`, `'0,01%'`, `'33,33%'` |
| `capitalService.test.ts` | `getSettings()` po seedzie | `baseCurrency: 'PLN'` |
| `CapitalProvider.test.tsx` | `usePortfolioSnapshot()` po `addValuation` przez serwis z kontekstu | re-render z nowym `totalMinor` |
|  | `listValuations` wołane podczas jednego ładowania snapshotu | dokładnie 1 raz, bez `holdingId` (spy) |
| `dashboardData.test.ts` | tryb `classes` / `holdings` na snapshocie z pozycją ujemną | `holdings` nie zawiera pozycji ujemnej; kolor pozycji = kolor jej klasy |
| `DashboardScreen.test.tsx` (przez `<App dbName>`) | start | aktywny „Pulpit” (`aria-current="page"`); pusty stan z przyciskiem „Przejdź do klas i pozycji” |
|  | kliknięcie „Przejdź do klas i pozycji” | widok klas (nagłówek „Klasy aktywów”) |
|  | dwie pozycje w różnych klasach: 750,00 i 250,00 | „Kapitał netto” `1000,00 zł`; legenda: `75,00%` i `25,00%`; data ostatniej wyceny |
|  | przełączenie na „Pozycji” | caption „Alokacja według pozycji”, wiersze z nazwami pozycji |
|  | dodatkowa pozycja −200,00 | „Kapitał netto” `800,00 zł`; pozycja w „Poza wykresem” z `value-negative`; udziały bez zmian (75/25) |
|  | pozycja bez wyceny | „Bez wyceny: {nazwa}” |
|  | ponowny render z tą samą bazą | te same wartości |

## Review Focus

- D11: udział klasy = suma udziałów pozycji (nie osobny `apportion`); suma zawsze 100,00% albo 0.
- Jedno zapytanie o wyceny na odświeżenie pulpitu.
- Recharts tylko w `AllocationChart.tsx`; wykres `aria-hidden`, dane dostępne w tabeli.
- Rozmiar bundla i precache PWA po dodaniu Recharts (build bez ostrzeżeń workboxa o pominiętych plikach).
