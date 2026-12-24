# T24 — Ergonomia mobilna: nawigacja, tabele, ikonki

## Status

`done` · zaakceptowane przez Człowieka 2026-12-24 · PR #50 zmergowany 2026-12-24 · plan: [`T24-mobile-ergonomics.plan.md`](T24-mobile-ergonomics.plan.md).

## Cel

Na telefonie 360 px sekcja „Budżet” jest spokojna i czytelna: nawigacja i zakładki zajmują po jednym wierszu, kwoty widać w całości, a listy są niższe dzięki ikonkom. Zmienia się tylko `ui/`. Usuwanie jest w T25.

## Kontekst

- [`PLAN.md`](../../PLAN.md) §8: D17–D21, D25, D26, **D27**.
- Zadanie zastępuje dwa ustalenia: kryterium T22 „wszystkie zakładki widoczne bez przewijania” i układ czterech osobnych tabel planu z D18. Reguły zapisu komórek z D18 zostają.
- Zrzuty Człowieka nie dotarły z prośbą. Punkt odniesienia to pomiar na `47282c3` (Chromium, 360 × 740, dane syntetyczne):

| Miejsce | Dziś | Cel |
| ------- | ---- | --- |
| Nawigacja główna | 2 wiersze; przyklejony nagłówek ma 135 px i stale zasłania 18% ekranu | 1 wiersz; po przewinięciu przyklejone ≤ 56 px |
| Zakładki Budżetu | 2 wiersze (3 przy 320 px) | 1 wiersz |
| Początek treści pod zakładkami | 295 px | ≤ 180 px |
| Wiersz kategorii | 117–141 px, akcje w 2 wierszach | ≤ 56 px; oszczędności z powiązaniem ≤ 72 px (nazwa mieszcząca się w 1 linii) |
| Wiersz transakcji | 122–170 px | ≤ 88 px bez opisu i bez dopisku o dacie efektywnej |
| Tabele pulpitu | 548–613 px treści w 330 px, kwoty ucięte na krawędzi, nazwa ucięta „…” | cała kolumna „Wykonanie” widoczna na starcie, nazwa zawijana |
| Tabele planu | 4 osobno przewijane tabele, miesiące w różnych miejscach | 1 tabela, miesiące w jednej osi |
| Poziomy scroll strony | 0 px | 0 px |

## Decyzje UX (D27)

### Nawigacja

- **Próg mobilny:** istniejące `@media (max-width: 600px)`. Powyżej progu układ nagłówka zostaje bez zmian.
- **Nawigacja główna:** cztery równe kolumny w jednym wierszu. Na mobile widać skróty „Pulpit”, „Klasy”, „Budżet”, „Kopia”. Pełna nazwa zostaje w `aria-label`, a reszta etykiety jest ukryta w CSS.
- **Nagłówek:** wiersz z logo i przełącznikiem motywu odjeżdża przy przewijaniu, a przyklejony zostaje wiersz nawigacji (stała wysokość wiersza logo i ujemne `top` nagłówka).
- **Tło paska:** na mobile nieprzezroczyste (`--bg`), żeby treść nie prześwitywała pod etykietami.
- **Tytuł „Budżet”:** na mobile ukryty wizualnie (jak `sr-only`), bo powtarza aktywną pozycję nawigacji. Nagłówek `h2` zostaje dla czytników.
- **Zakładki Budżetu:** jeden wiersz przewijany poziomo we własnym kontenerze, bez zawijania i bez widocznego paska przewijania. Kolejność z D21 i D24 zostaje. Wybrana zakładka jest przewijana do widoku (`scrollIntoView` z `block: 'nearest'`, `inline: 'nearest'`; w jsdom funkcji nie ma, więc wywołanie warunkowe). Ucięta zakładka przy krawędzi sygnalizuje, że jest ich więcej.

### Dół ekranu

- `index.html`: `viewport-fit=cover`, inaczej `env(safe-area-inset-*)` zwraca 0.
- `.app`: dolny padding `calc(5rem + env(safe-area-inset-bottom))`. Boczne paddingi i nagłówek uwzględniają `safe-area-inset-left/right`, a nagłówek także `safe-area-inset-top`.
- Bez elementów `position: fixed` na dole i bez `100vh`. Dzięki temu pasek przeglądarki nie ma czego zasłonić po przewinięciu do końca.

### Tabele

- **Kontener:** `.plan-table-wrapper` przewija się w poziomie (`overscroll-behavior-x: contain`), ma `role="region"`, `tabIndex={0}` i `aria-label`. `scroll-padding-left` równe szerokości kolumny nazwy chroni aktywne pole przed schowaniem się pod nią.
- **Kolumna nazwy:** przyklejona, na mobile `8rem`, nazwa zawija się zamiast wielokropka. Ma nieprzezroczyste tło i cienką krawędź po prawej.
- **Liczby:** kwoty i ich nagłówki do prawej, `tabular-nums`, bez zawijania. Format `formatMoney` bez zmian.
- **Plan:** jedna tabela na rok z podpisem „Plan {rok}”. Każdy rodzaj to osobny `<tbody aria-labelledby>`; jego pierwszy wiersz to nazwa rodzaju w kolumnie przyklejonej oraz miesiące i „Suma”. Na końcu grupy „Razem”, a na końcu tabeli grupa „Do rozdysponowania”.
- **Start planu:** dla bieżącego roku kontener ustawia się na bieżącym miesiącu, dla innych lat na styczniu. Dzieje się to tylko przy wejściu i zmianie roku, nigdy po zapisie komórki.
- **Pole planu:** szerokość rośnie z tekstem, `max(6.5rem, (n + 2)ch)`. Wygląd z tokenów (`--surface`, `--border-strong`), także w motywie ciemnym.
- **Pulpit:** trzy tabele wykonania zostają osobno, z tymi samymi regułami i jednakową szerokością kolumn.
- **Pola tekstowe i listy na mobile:** `font-size: 16px`, żeby iOS nie powiększał strony po dotknięciu pola.

### Podsumowania

- Na mobile kafelki pulpitu i podsumowanie transakcji stają się jedną kartą z wierszami: etykieta po lewej, wartość po prawej, „z planu …” mniejszym tekstem pod wartością. Ta sama struktura `<dl>`, zmiana w CSS.
- Pasek roku i wybór okresu na pulpicie są w jednym wierszu; przy 320 px mogą się zawinąć.

### Ikonki

Własne SVG inline (`viewBox 0 0 20 20`, `stroke="currentColor"`, grubość 1,6, `aria-hidden`), jak w `ThemeToggle`. Bez biblioteki ikon.

| Akcja | Ikona | Gdzie |
| ----- | ----- | ----- |
| Zmień nazwę / Edytuj | ołówek | kategorie, transakcje, klasy, pozycje, wyceny |
| W górę / W dół | strzałka w górę / w dół | kategorie |
| Archiwizuj | pudełko | kategorie, klasy, pozycje |
| Usuń | kosz, kolor `--danger` | transakcje, wyceny (nowe miejsca w T25) |

- **Rozmiar:** przycisk 36 × 44 px, ikona 20 px. Pięć akcji zajmuje 180 px, więc obok mieści się nazwa kategorii.
- **Nazwy:** `aria-label` dokładnie jak dziś (z nazwą elementu), `title` to krótka etykieta akcji.
- **Tekst zostaje** przy akcjach głównych i rzadkich: „Dodaj”, „Zapisz”, „Anuluj”, „Potwierdź usunięcie”, „Przywróć”, „Wyceny”, „Cofnij import”.
- **Powiązanie z kapitałem:** przycisk „Powiąż” znika, a klikalna staje się linia „Powiązanie: …” pod nazwą (ta sama `aria-label`).
- **Fokus:** gdy po przesunięciu użyty przycisk stanie się nieaktywny (pierwszy lub ostatni wiersz), fokus przechodzi na strzałkę w przeciwną stronę.
- Ikonki obowiązują też na desktopie, żeby był jeden wariant komponentów.

## Kontrakty

```tsx
// src/ui/icons.tsx
export type IconName = 'edit' | 'up' | 'down' | 'archive' | 'delete';
export function Icon({ name }: { name: IconName }): JSX.Element;

// src/ui/IconButton.tsx — przekazuje pozostałe atrybuty i ref do <button type="button">
export interface IconButtonProps extends Omit<ComponentPropsWithRef<'button'>, 'children' | 'title'> {
  icon: IconName;
  label: string;      // aria-label, np. „Zmień nazwę: Wydatek A”
  title: string;      // np. „Zmień nazwę”
  danger?: boolean;
}
```

## Pliki

```
index.html
src/ui/icons.tsx                       (nowy)
src/ui/IconButton.tsx                  (nowy) + IconButton.test.tsx (nowy)
src/ui/App.tsx                         + App.test.tsx
src/ui/BudgetScreen.tsx                + BudgetScreen.test.tsx
src/ui/BudgetCategoriesSection.tsx
src/ui/BudgetPlanSection.tsx           + BudgetPlanSection.test.tsx
src/ui/PlanCell.tsx
src/ui/BudgetDashboardSection.tsx      + BudgetDashboardSection.test.tsx
src/ui/BudgetTransactionsSection.tsx   + BudgetTransactionsSection.test.tsx
src/ui/AssetClassItem.tsx, src/ui/HoldingItem.tsx   + ClassesScreen.test.tsx
src/ui/ValuationsPanel.tsx             + ValuationsPanel.test.tsx
src/ui/texts.ts
src/ui/styles.css
```

## Ograniczenia

- Bez zmian w `domain/`, `storage/`, `app/`, schemacie i kopii. Bez nowych zależności.
- Kolejność zakładek, obliczenia i zapis komórek planu bez zmian.
- Kontrast tekstu ≥ WCAG AA w obu motywach; działają `prefers-reduced-motion`, `prefers-reduced-transparency` i `prefers-contrast`.
- Tylko syntetyczne dane w testach i na zrzutach.

## Przypadki brzegowe (360 px)

| Przypadek | Oczekiwane |
| --------- | ---------- |
| Nazwa kategorii 60 znaków bez spacji | zawija się, ikonki zostają w wierszu, wiersz rośnie |
| Kwota `12 345 678,90 zł` w karcie, tabeli i transakcji | widoczna w całości, bez zawijania i nakładania |
| Kwota `12345678,00` w polu planu | cały tekst widoczny |
| Błąd w komórce planu | komunikat pod polem, nie wchodzi pod kolumnę nazwy |
| Brak kategorii w rodzaju / pusty okres | tekst pustego stanu widoczny bez przewijania |
| Kategoria archiwalna w planie | nazwa z „(archiwum)” zawinięta, pola tylko do odczytu |
| Wpływ przesunięty („liczone od …”) i opis transakcji | dodatkowe linie pod kategorią, kwota i ikonki bez zmian |
| Formularz edycji w wierszu listy | pełna szerokość, bez poziomego scrolla |
| Szerokość 320 px i tekst powiększony do 200% | nic nie zachodzi na siebie; strona bez poziomego scrolla |
| Telefon poziomo z wycięciem | treść poza wycięciem |

## Wpływ na testy

- Zapytania po `aria-label` („Edytuj pozycję …”, „Zmień nazwę: …”) zostają bez zmian, bo nazwy dostępne się nie zmieniają.
- `BudgetPlanSection.test.tsx`: sześć zapytań `getByRole('table', { name: 'Wpływy' | 'Wydatki' | 'Do rozdysponowania' })` przechodzi na `getByRole('rowgroup', { name: … })`. Asercje kwot zostają.
- jsdom nie liczy układu, więc wysokości, przewijanie i ucinanie sprawdza E2E (kryterium 3).

| Plik testu | Nowy przypadek | Oczekiwane |
| ---------- | -------------- | ---------- |
| `IconButton.test.tsx` | render, klik, `disabled`, `ref` | nazwa z `label`, `title`, SVG ukryte dla czytników |
| `App.test.tsx` | nawigacja | przyciski mają pełne nazwy „Klasy i pozycje” i „Kopia zapasowa” |
| `BudgetScreen.test.tsx` | akcje kategorii | ikonki mają `title` i dotychczasowe nazwy |
|  | przesunięcie na pierwsze miejsce | fokus na „W dół” tego samego wiersza |
|  | linia powiązania w oszczędnościach | klik otwiera formularz powiązania |
|  | zmiana zakładki | brak wyjątku, gdy `scrollIntoView` nie istnieje |
| `BudgetPlanSection.test.tsx` | siatka | jedna tabela „Plan 2026”, cztery grupy w kolejności Wpływy, Wydatki, Oszczędności, Do rozdysponowania |
| `BudgetDashboardSection.test.tsx` | tabele | trzy regiony z nazwą, osiągalne klawiaturą |

## Kryteria akceptacji

1. `npm ci && npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → kod 0; CI zielone na SHA z pakietu.
2. Testy z tabeli wyżej istnieją i są zielone.
3. Playwright na `npm run preview` (360 × 740 i 320 × 640, oba motywy, dane syntetyczne z przypadkami brzegowymi), wyniki w raporcie:
   1. spełniona kolumna „Cel” z tabeli pomiarów (wysokości mierzone przy 360 px);
   2. na każdej z sześciu zakładek i na trzech pozostałych ekranach `scrollWidth` dokumentu ≤ szerokość okna;
   3. nawigacja i zakładki mają po jednym wierszu, a wybrana zakładka jest cała w widoku;
   4. żadna kwota ani pole planu nie ma `scrollWidth > clientWidth`;
   5. w planie nagłówek miesiąca i kwoty wszystkich grup mają tę samą prawą krawędź (± 1 px);
   6. po przewinięciu na koniec dolna krawędź „Do rozdysponowania” i „Największych kategorii” jest ≥ 64 px nad dołem okna;
   7. brak błędów konsoli.
4. 1280 px: nagłówek i kafelki wyglądają jak przed zmianą.
5. Zrzuty 360 px (Pulpit, Kategorie, Plan, Transakcje) w raporcie. Człowiek sprawdza dół ekranu na swoim telefonie, bo paska przeglądarki nie da się odtworzyć w teście.

## Review Focus

- Jedna tabela planu: zapis komórek z D18 bez regresji, brak skoku przewijania po zapisie.
- Przyklejona kolumna: tło w obu motywach, wiersze archiwalne, fokus pola pod kolumną.
- Nazwy dostępne przycisków identyczne jak przed zmianą.
