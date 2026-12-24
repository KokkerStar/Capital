# T14 — Plan budżetu: siatka kategoria × miesiąc

## Status

`proposed` · czeka na akceptację Człowieka (razem z decyzją D18 w [`PLAN.md`](../../PLAN.md) §8) · plan zostanie dopisany po akceptacji

## Cel

Użytkownik planuje budżet na wybrany rok w zakładce „Plan”. Siatka ma trzy sekcje (wpływy, wydatki, oszczędności), wiersz dla każdej kategorii i 12 kolumn miesięcy plus sumę. Każda komórka jest polem kwoty. Edycja od razu przelicza:

- sumę wiersza;
- sumę sekcji w miesiącu i roku;
- wiersz „Do rozdysponowania” (wpływy − wydatki − oszczędności).

## Kontekst

- [`PLAN.md`](../../PLAN.md): §5 „Budget Planning”, reguły 1–3; §8 D13, D15, D16, D17, **D18 (proponowana w tym PR)**.
- Na `main`:
  - `src/domain/budget/plan.ts` (`planRowTotals`, `planSectionTotals`, `toBeAllocated`, `MonthArray`);
  - `period.ts` (`periodMonths`);
  - `shared/money.ts` (`parseAmountInput`, `formatAmountInput`, `formatMoney`);
  - `validatePlanEntry`;
  - `src/storage/` (`listPlanEntries`, `getPlanEntry`, `putPlanEntry`, `deletePlanEntry`; unikalny indeks pary kategoria–miesiąc);
  - `src/app/capitalService.ts` i `CapitalProvider.tsx` (wzorzec z T13);
  - `src/ui/BudgetScreen.tsx` (zakładki), `dashboardData.ts` (wzorzec czystych danych widoku).
- Poza zakresem: transakcje i wykonanie budżetu (T15+), kopiowanie wartości między miesiącami, import z arkusza.

## Kontrakty

### App

`src/app/capitalService.ts`, nowe metody `CapitalService`:

```ts
listPlanEntries(opts: { year: number }): Promise<BudgetPlanEntry[]>;          // miesiące YYYY-01..YYYY-12
setPlanAmount(categoryId: string, month: IsoMonth, amountMinor: number):
  Promise<BudgetCommandResult<BudgetPlanEntry | null>>;                    // null = wpis usunięty albo go nie było
```

Reguły `setPlanAmount`:

- Walidacja `validatePlanEntry({ categoryId, month, amountMinor, currency: BASE_CURRENCY })`. Kategoria musi istnieć i nie być zarchiwizowana; inaczej `err([{ field: 'categoryId', code: 'required' }])`.
- `amountMinor === 0`: usuwa istniejący wpis pary i zwraca `ok(null)`. Bez wpisu nic nie robi i też zwraca `ok(null)`.
- `amountMinor > 0`: aktualizuje istniejący wpis (to samo `id` i `createdAt`, nowe `updatedAt`) albo tworzy nowy (`newId`, `now`).
- `CapitalProvider` podbija `version` po każdym `ok`.

`CapitalProvider.tsx` + `index.ts`: hook `usePlanEntries(year: number): BudgetPlanEntry[] | undefined` (wzorzec `useBudgetCategories`).

### Dane widoku

`src/ui/budgetPlanData.ts` (czyste funkcje, bez Reacta):

```ts
export interface PlanGridRow {
  category: BudgetCategory;
  months: MonthArray;      // kwoty w groszach, 0 gdy brak wpisu
  total: number;
  readOnly: boolean;       // true dla zarchiwizowanej kategorii
}
export interface PlanGridSection {
  kind: BudgetKind;
  rows: PlanGridRow[];     // kolejność jak listBudgetCategories (order, nazwa)
  totals: PlanTotals;      // planSectionTotals
}
export interface PlanGrid {
  year: number;
  months: IsoMonth[];      // 12 miesięcy roku
  sections: [PlanGridSection, PlanGridSection, PlanGridSection]; // income, expense, savings
  toBeAllocated: PlanTotals;
}
export function buildPlanGrid(
  categories: readonly BudgetCategory[],   // z archiwalnymi
  entries: readonly BudgetPlanEntry[],     // dowolne lata; funkcja bierze tylko `year`
  year: number,
): PlanGrid;
```

- Wiersz zarchiwizowanej kategorii pojawia się tylko wtedy, gdy ma wpis w danym roku (D15). Jest `readOnly` i liczy się do sum.
- Sumy sekcji i „Do rozdysponowania” korzystają z funkcji domeny. Ta funkcja ich nie liczy na nowo.

### UI

- `BudgetScreen.tsx`: zakładki w kolejności „Kategorie”, „Plan”, „Ustawienia” (D18); domyślnie nadal „Kategorie”.
- `BudgetPlanSection.tsx` ma:
  - pasek roku: „Poprzedni rok” / „Następny rok” (przyciski z etykietą) i rok jako tekst (`aria-live="polite"`). Domyślnie rok z `useToday()`.
  - pusty stan, gdy nie ma żadnej kategorii: „Dodaj kategorie w zakładce Kategorie, aby zaplanować budżet.”.
  - trzy tabele (`<table>` z `<caption>` „Wpływy” / „Wydatki” / „Oszczędności”). Wiersz nagłówka zawiera „Kategoria”, skróty miesięcy (`sty`…`gru`) i „Suma”. Wiersze kategorii mają pola `input` w komórkach, a wiersz stopki „Razem” sumy sekcji. Sekcja bez wierszy pokazuje jeden wiersz „Brak kategorii w tej grupie.”.
  - pod tabelami tabelę „Do rozdysponowania” z 12 miesiącami i sumą. Wartość ujemna ma klasę `amount-negative`, a jej tekst zawiera znak minus z `formatMoney`.
- `PlanCell.tsx` (komórka):
  - pole `type="text"`, `inputMode="decimal"`, z etykietą dostępności „{kategoria}, {pełna nazwa miesiąca} {rok}” (np. „Wydatek B, marzec 2026”);
  - pokazuje `formatAmountInput(kwota)` albo pusty tekst dla 0;
  - zapis przy `blur` i Enter, tylko gdy tekst się zmienił. Pusty tekst oznacza 0. Błąd `parseAmountInput` daje `aria-invalid`, komunikat w dymku pod polem (`amountErrorMessage`) i brak zapisu;
  - Escape przywraca ostatnią zapisaną wartość;
  - dla `readOnly` pole ma atrybut `readOnly`, a wiersz klasę `plan-row-archived` i dopisek „(archiwum)” przy nazwie.
- Sumy wierszy, sekcji i „Do rozdysponowania” są formatowane przez `formatMoney` i odświeżają się po zapisie przez `version`.
- `styles.css`: kontener tabeli z `overflow-x: auto`, przyklejona pierwsza kolumna (`position: sticky; left: 0`), wąskie pola (ok. 6rem), liczby wyrównane do prawej. Strona nie ma poziomego scrolla przy 360 px; przewija się tylko kontener tabeli.

## Pliki

```
src/app/capitalService.ts                      + capitalService.test.ts
src/app/CapitalProvider.tsx                    + CapitalProvider.test.tsx
src/app/index.ts
src/ui/budgetPlanData.ts                       + budgetPlanData.test.ts      (nowe)
src/ui/BudgetPlanSection.tsx                   (nowy)
src/ui/PlanCell.tsx                            (nowy)
src/ui/BudgetPlanSection.test.tsx              (nowy)
src/ui/BudgetScreen.tsx                        + BudgetScreen.test.tsx
src/ui/texts.ts
src/ui/styles.css
```

## Ograniczenia

- Bez nowych zależności i bez zmian schematu bazy, formatu kopii ani `domain/` (funkcje planu już są).
- Kwoty tylko w groszach; parsowanie i formatowanie przez istniejące funkcje `shared/money.ts`.
- Fixtures syntetyczne („Wpływ A”, „Wydatek B”, „Oszczędność C”).
- Pole zapisuje się raz na zmianę: blur po Enter nie zapisuje drugi raz.
- TDD: app → dane widoku → UI.

## Kryteria akceptacji

1. `npm ci && npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → kod 0; `ci.yml` zielone na SHA z pakietu.
2. Testy z tabeli niżej istnieją i są zielone; dotychczasowe przechodzą (zmiana tylko tam, gdzie zakładki mają nową kolejność).
3. Scenariusz ręczny na `npm run preview` w szerokości 360 px i na desktopie:
   1. Kategorie „Wpływ A” i „Wydatek B”.
   2. W planie na bieżący rok: Wpływ A w styczniu 5 000,00, Wydatek B w styczniu 1 200,50, a w lutym 300.
   3. Następny rok, potem powrót.
   4. Wyczyszczenie lutego.
   5. Odświeżenie strony.

   Oczekiwane: „Do rozdysponowania” w styczniu wynosi 3 799,50 zł, luty jest pusty, sumy zgadzają się po odświeżeniu, a strona nie ma poziomego scrolla. Dowód: opis i zrzut 360 px w raporcie.

| Plik testu | Przypadek | Oczekiwane |
| ---------- | --------- | ---------- |
| `capitalService.test.ts` | `setPlanAmount(cat, '2026-01', 500_000)` → `listPlanEntries({ year: 2026 })` | jeden wpis z kwotą |
|  | drugi `setPlanAmount` tej pary z 600_000 | to samo `id` i `createdAt`, nowe `updatedAt`, kwota 600_000 |
|  | `setPlanAmount(…, 0)` na istniejącym / nieistniejącym wpisie | `ok(null)`; wpis usunięty / brak zmian |
|  | kwota −1, miesiąc `2026-13`, kategoria archiwalna, nieistniejąca kategoria | `err` z polem `amountMinor` / `month` / `categoryId` / `categoryId`; brak zapisu |
|  | `listPlanEntries({ year: 2026 })` przy wpisach z 2025-12 i 2027-01 | tylko wpisy 2026 |
| `CapitalProvider.test.tsx` | `usePlanEntries(2026)` po `setPlanAmount` | lista z nowym wpisem |
| `budgetPlanData.test.ts` | 2 wpływy, 1 wydatek, wpisy w styczniu i grudniu | wiersze z `months[0]`, `months[11]`, `total`; sumy sekcji; `toBeAllocated.months[0]` = wpływy − wydatki |
|  | zarchiwizowana kategoria z wpisem w roku / bez wpisu | jest jako `readOnly` i liczy się do sum / nie ma jej |
|  | wpisy z innego roku | pominięte |
|  | brak kategorii | 3 puste sekcje, sumy zerowe |
| `BudgetPlanSection.test.tsx` | zakładka „Plan” bez kategorii | komunikat o dodaniu kategorii |
|  | wpisanie „5000” w styczniu Wpływ A i Tab | suma wiersza i „Razem” = 5 000,00 zł; „Do rozdysponowania” styczeń = 5 000,00 zł |
|  | wpisanie „1200,50” w styczniu Wydatek B | „Do rozdysponowania” styczeń = 3 799,50 zł |
|  | wartość ujemna w „Do rozdysponowania” | klasa `amount-negative` |
|  | wyczyszczenie pola i Tab | pole puste, suma wraca, wpis usunięty |
|  | „12,345” i Enter | komunikat „Maksymalnie 2 miejsca po przecinku.”, `aria-invalid`, suma bez zmian |
|  | Escape po wpisaniu | wraca poprzednia wartość, brak zapisu |
|  | „Następny rok” | rok +1, pola puste; „Poprzedni rok” przywraca wartości |
|  | zarchiwizowana kategoria z wpisem | wiersz z „(archiwum)”, pole `readOnly` |
|  | Enter, potem blur bez zmiany | jeden zapis (spy na `setPlanAmount`) |
| `BudgetScreen.test.tsx` | zakładki | kolejność „Kategorie”, „Plan”, „Ustawienia” |

## Review Focus

- Zapis komórki: raz na zmianę, puste = usunięcie (D16), Escape, komunikaty błędów.
- Sumy pochodzą z funkcji domeny, nie są liczone ponownie w UI.
- Archiwalne kategorie: widoczne tylko z wpisami w roku, tylko do odczytu, liczą się do sum.
- 360 px: przewija się tylko tabela, kolumna nazw przyklejona, etykiety pól z nazwą kategorii i miesiącem.
