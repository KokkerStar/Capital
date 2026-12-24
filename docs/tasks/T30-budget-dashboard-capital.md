# T30 — Pulpit budżetu: wykres kapitału i spokojniejszy układ

## Status

`proposed` · zlecone przez Człowieka 2026-12-24, czeka na akceptację. Nie wdrażać przed `approved`. Po akceptacji Architekt dopisuje `T30-budget-dashboard-capital.plan.md`.

## Cel

„Budżet → Pulpit” zaczyna się od salda okresu, pokazuje alokację kapitału jako jedyny wykres, a wykonanie budżetu podaje w czystych tabelach bez przewijania w bok.

## Kontekst

- [`PLAN.md`](../../PLAN.md) §5 (reguły 6–10), §8: D2, D6, D11, D21, D27, **D32**.
- Pomiary na `50d1d39`, 360 × 740 i 1280 × 800, dane syntetyczne (13 kategorii, 5 pozycji).

### Wykresy kapitału: co jest, czego brakuje

| Element | Stan w repo |
| ------- | ----------- |
| Pierścień alokacji według klas albo pozycji, z tabelą kwot i udziałów | **jest** od T07, tylko w głównym menu „Pulpit” (`DashboardScreen.tsx`, `AllocationChart.tsx`) |
| Warunek widoczności | co najmniej jedna aktywna pozycja z wyceną **większą od zera**; bez niej jest „Dodaj pozycje i ich wyceny, żeby zobaczyć alokację.” |
| Obliczenia udziałów | **są**: `buildPortfolioSnapshot` (`domain/`), `usePortfolioSnapshot` (`app/`), `toAllocationRows` (`ui/`) |
| Kapitał w „Budżet → Pulpit” | **brak**, także ukryty; dodaje go to zadanie |
| Zmiana wartości kapitału w czasie | **brak** na każdym ekranie; historia wycen jest w bazie, więc wykres jest możliwy bez zmiany schematu |

Wykresy w „Budżet → Pulpit” („Największe kategorie”, T17) to trzy pierścienie liczone z **transakcji**. To nie są wykresy kapitału.

### Problemy obecnego układu

| Miejsce | Dziś | Cel |
| ------- | ---- | --- |
| Hierarchia | 6 równorzędnych kafelków; na 1280 px szósty sam w drugim wierszu | saldo jako liczba główna, pod nim trzy rodzaje |
| Tabele na 360 px | 627 px treści w 330 px, trzy z pięciu kolumn liczb poza ekranem | 0 px przewijania dla kwot do 999 999,99 zł |
| Kolumny „Pozostało” i „Przekroczenie” | w każdym wierszu co najmniej jedna równa 0 | jedna kolumna „Do planu” |
| Czerwony kolor | także przy wpływach i oszczędnościach ponad plan | tylko przekroczone wydatki |
| Wykresy | 3 pierścienie z transakcji, 1089 px na telefonie | 1 pierścień kapitału |

## Decyzje UX (D32)

Kolejność na ekranie: okres → podsumowanie → kapitał → Wpływy → Wydatki → Oszczędności. Odstęp między kartami 20 px, padding karty 20 px.

1. **Okres:** wybór roku i miesiąca bez zmian działania; na 1280 px strzałki i lista w jednej linii.
2. **Podsumowanie:** jedna karta. „Saldo okresu” 32 px, pod nim „Stopa oszczędności 24,00% · minęło 24 z 31 dni”. Niżej Wpływy, Wydatki, Oszczędności z „z planu …”: trzy kolumny na komputerze, trzy wiersze na telefonie. Wzór stopy jest tylko w Ustawieniach.
3. **Kapitał:** tytuł i kwota netto, „Ostatnia wycena: …”, pierścień 160 px według klas i legenda z kwotą oraz udziałem. Karta pokazuje stan z ostatnich wycen i **nie zależy od wybranego okresu**. Przełącznik klasy/pozycje zostaje w głównym „Pulpicie”.
4. **Tabele:** trzy kolumny.

   | Kolumna | Pierwsza linia | Druga linia, mniejsza |
   | ------- | -------------- | --------------------- |
   | Kategoria | nazwa | „80,00% planu” albo „bez planu” |
   | Wykonanie | kwota | „z 8000,00 zł”; pominięta bez planu |
   | Do planu | `plan − wykonanie`, ze znakiem | — |

   „Razem” ma ten sam układ. Wartość ujemna jest czerwona tylko w Wydatkach. Kolejność wierszy (reguła 10) bez zmian.
5. **Bez wykresów transakcji:** „Największe kategorie” znika z pulpitu, a zakładka „Transakcje” pozostaje listą. Bez pasków postępu i mini-wykresów.

## Kontrakty

```tsx
// src/ui/AllocationChart.tsx — size domyślnie 240; promienie proporcjonalne (64/240, 104/240),
// stroke="var(--surface)", żeby w motywie ciemnym nie było białych krawędzi
export function AllocationChart(props: { rows: readonly AllocationRow[]; size?: number }): JSX.Element;

// src/ui/BudgetCapitalCard.tsx (nowy) — usePortfolioSnapshot + toAllocationRows(snapshot, 'classes')
export function BudgetCapitalCard(props: { onGoToClasses: () => void }): JSX.Element;

// App → BudgetScreen → BudgetDashboardSection
{ onGoToClasses: () => void }

// src/ui/budgetDashboardData.ts — DashboardRow i DashboardSection
toPlanMinor: number; // budgetMinor − trackedMinor
```

Z `BudgetDashboard` znika `charts`, a z modułu `DashboardSlice`, `SLICE_COLORS`, `OTHER_COLOR` i `sliceFill`. `topCategories` w `domain/` zostaje z testami (reguła 10).

## Kroki

Każdy krok: czerwony test → kod → zielony test → commit.

1. `toPlanMinor` i usunięcie `charts` w `budgetDashboardData.ts`.
2. Parametr `size` w `AllocationChart`; główny Pulpit bez zmian wymiarów.
3. `BudgetCapitalCard` ze wszystkimi stanami i przejściem do „Klasy i pozycje”.
4. Nowy układ podsumowania i tabel w `BudgetDashboardSection`.
5. Usunięcie `BudgetDonutChart`, nieużywanych tekstów, reguł CSS i zmiennych `--chart-N`.
6. Pomiary Playwright i zrzuty.

## Pliki

```
src/ui/App.tsx, src/ui/BudgetScreen.tsx
src/ui/BudgetDashboardSection.tsx      + BudgetDashboardSection.test.tsx
src/ui/BudgetCapitalCard.tsx (nowy)    + BudgetCapitalCard.test.tsx (nowy)
src/ui/AllocationChart.tsx
src/ui/budgetDashboardData.ts          + budgetDashboardData.test.ts
src/ui/BudgetDonutChart.tsx            (usunięty)
src/ui/texts.ts, src/ui/styles.css
```

## Ograniczenia

- Bez zmian w `domain/`, `storage/`, `app/`, schemacie i kopii. Bez nowych zależności.
- Recharts nadal ładowany leniwie. Wykres ma `aria-hidden`, a dane niesie legenda.
- Główny „Pulpit” kapitału zachowuje układ i przełącznik.
- Poza zakresem: wykres kapitału w czasie (osobne zadanie, jeśli Człowiek je wybierze).

## Przypadki brzegowe

| Przypadek | Oczekiwane |
| --------- | ---------- |
| Brak wycen albo wszystkie ≤ 0 | karta z kwotą netto, tekstem „Dodaj pozycje i ich wyceny, żeby zobaczyć alokację.” i przyciskiem „Przejdź do klas i pozycji”; bez pustego pierścienia |
| Pozycje ujemne lub bez wyceny | liczone jak na głównym Pulpicie (D6, D11); klasa poza wykresem ma „—” zamiast udziału; pod legendą istniejąca adnotacja |
| Wczytywanie lub błąd danych kapitału | komunikat w karcie; reszta pulpitu działa |
| Brak kategorii budżetu | podpowiedź o kategoriach, a pod nią karta kapitału |
| Wykonanie bez planu | „bez planu”, „Do planu” ujemne |
| Wpływ lub oszczędność ponad plan | wartość ujemna bez czerwieni |
| Wpływy = 0 | „Stopa oszczędności —” |
| Zmiana roku lub miesiąca | karta kapitału bez zmian |
| Nazwa 60 znaków bez spacji, kwota `12 345 678,90 zł` | nazwa się zawija; tabela może się przewinąć we własnym kontenerze, strona nie |

## Kryteria akceptacji

1. `npm ci && npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → kod 0; CI zielone.
2. Testy jednostkowe i komponentów:
   1. wydatek 1200 przy planie 1000 → `toPlanMinor = -20000`, komórka czerwona; oszczędność 1200 przy planie 1000 → ta sama wartość bez czerwieni;
   2. suma „Do planu” sekcji = suma wierszy = plan − wykonanie;
   3. pozycje 750 i 250 zł w dwóch klasach → w „Budżet → Pulpit” kwota 1000,00 zł, udziały 75,00% i 25,00%, jeden `allocation-chart`; te same liczby na głównym Pulpicie;
   4. bez wycen: brak wykresu, a przycisk otwiera „Klasy i pozycje”;
   5. zmiana miesiąca i roku nie zmienia karty kapitału;
   6. brak nagłówka „Największe kategorie” i elementów `budget-donut`; zakładka „Transakcje” bez elementów `svg.recharts-surface`.
3. Playwright na `npm run preview`, 360 × 740, 320 × 640 i 1280 × 800, oba motywy:
   1. przy 360 px i kwotach do 999 999,99 zł każda tabela ma `scrollWidth ≤ clientWidth`, a strona na każdej szerokości 0 px poziomego scrolla;
   2. prostokąty kart i tekstów w wierszu nie nachodzą na siebie; żadna kwota nie jest ucięta ani zawinięta;
   3. saldo ma największy tekst w treści pulpitu; przy 1280 px trzy rodzaje są w jednym wierszu;
   4. przy 360 px górna krawędź karty kapitału ≤ 640 px od góry strony;
   5. brak błędów konsoli.
4. Zrzuty 360 i 1280 px (z wycenami i bez) w raporcie.

## Review Focus

- Karta kapitału i główny Pulpit czytają ten sam snapshot, bez drugiego liczenia udziałów.
- Kontrast drugiej linii i koloru przekroczenia ≥ WCAG AA w obu motywach.
- `domain/` nietknięta mimo usunięcia wykresów kategorii.
