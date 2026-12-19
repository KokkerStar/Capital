# T06 — Wyceny pozycji: wprowadzanie, historia, poprawki

## Status

`proposed` · Architekt: Claude · 2026-12-19 · po akceptacji: plan krok po kroku w `T06-valuations-ui.plan.md` (skill `writing-plans`).

## Cel

Przy każdej pozycji widać jej bieżącą wartość i datę ostatniej wyceny. Użytkownik dodaje nową wycenę (kwota po polsku + data), przegląda historię wycen pozycji, poprawia pomyłkę albo usuwa błędny wpis. Wszystko trwałe w IndexedDB.

## Kontekst

- [`PLAN.md`](../../PLAN.md): §4 (`valuations`, bieżąca wartość = najnowsza wycena), §6, §8 D1 (PLN), D3 (historia wycen), D6 (ujemne dozwolone), D7.
- Na `main`: domena T03 (`parseAmountInput`, `formatMoney`, `validateValuation`, `latestValuation`, `isIsoDate`), storage T04 (`listValuations`, `putValuation`, `deleteValuation`), app + UI T05 (`createCapitalService`, `CapitalProvider`, hooki z `version`, `ClassesScreen`, `HoldingItem`, `texts.ts`).
- Uwagi z review T05 dotyczące tego zadania: (1) wyjątki komend w formularzach nie są obsłużone; w nowych formularzach T06 obsłuż je od razu (patrz UI). (2) Hooki przy zmianie opcji przez chwilę zwracają poprzednią listę; `useValuations` czyści wynik przy zmianie opcji.
- Poza zakresem: pulpit, suma kapitału i wykres (T07), backup (T08), wyceny w innych walutach.

## Kontrakty

### Domena (małe dodatki)

`src/domain/shared/money.ts`:

```ts
// Odwrotność parseAmountInput do pól formularza: bez waluty i separatorów tysięcy, przecinek dziesiętny, zawsze 2 miejsca.
export function formatAmountInput(amountMinor: number): string; // 123456 → '1234,56', -5 → '-0,05', 0 → '0,00'
```

`src/domain/shared/dates.ts`:

```ts
// Wyświetlanie daty bez przesunięć strefy czasowej (interpretacja jako UTC).
export function formatIsoDate(date: IsoDate, locale?: string): string; // domyślnie 'pl-PL': '2026-12-19' → '19.12.2026'
```

`src/domain/capital/validation.ts`: `ValidationCode` dostaje wartość `'futureDate'`.

### `src/app/capitalService.ts` (rozszerzenie)

```ts
export interface AppDeps { now: () => string; newId: () => string; today: () => IsoDate } // today: lokalna data urządzenia 'YYYY-MM-DD'
export type ValuationDraft = { date: IsoDate; amountMinor: number };

interface CapitalService {
  // … metody z T05 bez zmian …
  listValuations(opts?: { holdingId?: string }): Promise<Valuation[]>;           // rosnąco po dacie (jak storage)
  addValuation(holdingId: string, input: ValuationDraft): Promise<CommandResult<Valuation>>;
  updateValuation(id: string, input: ValuationDraft): Promise<CommandResult<Valuation>>;
  deleteValuation(id: string): Promise<void>;
}
```

Reguły:
- Domyślne `today` = lokalna data z `new Date()` (`getFullYear/getMonth/getDate`, nie `toISOString`, żeby po północy czasu polskiego nie wracał wczorajszy dzień UTC). Tylko w `capitalService.ts`.
- `addValuation`: pozycja musi istnieć (`NotFoundError`) i być aktywna razem ze swoją klasą, inaczej `err([{ field: 'holdingId', code: 'required' }])`. `currency` = waluta pozycji. Walidacja przez `validateValuation`; dodatkowo `date > today()` → issue `{ field: 'date', code: 'futureDate' }`. Wiele wycen tego samego dnia jest dozwolone (bieżąca to ostatnio utworzona, zgodnie z `latestValuation`).
- `updateValuation`: nieistniejące `id` → `NotFoundError`; te same reguły walidacji; zachowuje `id`, `holdingId`, `currency`, `createdAt`, `importBatchId`; ustawia `updatedAt`.
- `deleteValuation`: nieistniejące `id` → `NotFoundError`; usuwa trwale (D3: to jedyne twarde usuwanie).
- Opakowanie w `CapitalProvider` podbija `version` po udanym `addValuation`/`updateValuation` (`result.ok`) i po `deleteValuation`.

### Hook

```ts
export function useValuations(opts?: { holdingId?: string }): Valuation[] | undefined; // undefined = ładowanie; przy zmianie opcji wraca do undefined do czasu nowego wyniku
```

Eksport z `src/app/index.ts` razem z typem `ValuationDraft`.

### UI

- **Wiersz pozycji (`HoldingItem`)**: obok nazwy bieżąca wartość `formatMoney(...)` i „z dnia {formatIsoDate}” albo „Brak wyceny”. Wartość ujemna dostaje klasę CSS `value-negative`. Nowy przycisk „Wyceny” (`aria-expanded`, `aria-controls`, nazwa dostępna „Wyceny pozycji {nazwa}”) rozwija panel pod wierszem.
- **Panel wycen**:
  - Formularz „Nowa wycena”: pole „Kwota (PLN)” (`type="text"`, `inputMode="decimal"`, parsowane `parseAmountInput`), pole „Data” (`type="date"`, domyślnie `today`, `max` = `today`), przycisk „Zapisz wycenę”. Po sukcesie: pole kwoty puste, data wraca do dzisiaj, fokus na kwocie.
  - Historia: lista od najnowszej (data malejąco, przy remisie najnowszy `createdAt` pierwszy), każdy wpis: data, kwota, „Edytuj”, „Usuń”. Pusty stan: „Brak wycen tej pozycji.”.
  - „Edytuj” zamienia wpis w formularz z wypełnionymi polami (`formatAmountInput`, data); „Zapisz”/„Anuluj”/Escape jak w T05, fokus wraca do „Edytuj”.
  - „Usuń” bez okien dialogowych: dwuetapowo w miejscu — po kliknięciu przycisk zmienia się na „Potwierdź usunięcie” + „Anuluj”; potwierdzenie usuwa, anulowanie wraca. Fokus po usunięciu przechodzi na nagłówek/pierwszy element historii albo pole kwoty, gdy historia jest pusta.
- **Błędy**: komunikaty pod polami (`aria-describedby`, `aria-invalid`). Mapowanie: `AmountParseError` `empty` → „To pole jest wymagane.”, `invalidFormat` → „Wpisz kwotę, np. 1 234,56.”, `tooManyDecimals` → „Maksymalnie 2 miejsca po przecinku.”, `outOfRange` → „Kwota jest za duża.”; `invalidDate` → „Podaj poprawną datę.”, `futureDate` → „Data nie może być z przyszłości.”. Błąd parsowania kwoty zatrzymuje wysyłkę (serwis nie jest wołany).
- **Wyjątki komend**: każde wywołanie serwisu w nowych komponentach jest w `try/catch`; wyjątek pokazuje w panelu komunikat `role="alert"` „Nie udało się zapisać zmian. Odśwież stronę i spróbuj ponownie.” i nie zostawia nieobsłużonej obietnicy.
- Teksty w `src/ui/texts.ts`; style w `src/ui/styles.css`.

## Pliki

Tworzone lub zmieniane (pełna lista; poza nią nic nie zmieniasz):

```
src/domain/shared/money.ts        + money.test.ts       (formatAmountInput)
src/domain/shared/dates.ts        + dates.test.ts       (formatIsoDate)
src/domain/capital/validation.ts                         ('futureDate' w ValidationCode)
src/domain/index.ts                                      (eksport nowych funkcji)
src/app/capitalService.ts         + capitalService.test.ts
src/app/CapitalProvider.tsx       + CapitalProvider.test.tsx
src/app/index.ts
src/ui/HoldingItem.tsx
src/ui/ValuationsPanel.tsx        + ValuationsPanel.test.tsx
src/ui/ValuationForm.tsx                                 (formularz wspólny: nowa + edycja)
src/ui/ClassesScreen.tsx          + ClassesScreen.test.tsx (tylko jeśli potrzebne do przekazania danych)
src/ui/texts.ts
src/ui/styles.css
```

## Ograniczenia

- Bez nowych zależności npm.
- Granice warstw bez zmian: `ui/` → `app/`, `domain/`; `app/` → `storage/` przez `'../storage'`.
- Kwoty wyłącznie przez `parseAmountInput`/`formatAmountInput`/`formatMoney`; żadnego `parseFloat`, `Number(...)` na tekście kwoty ani `* 100` w `ui/` i `app/`.
- `now`/`newId`/`today` tylko jako domyślne `AppDeps` w `capitalService.ts`; testy wstrzykują stałe wartości.
- TDD: najpierw domena, potem serwis i provider, na końcu UI.

## Kryteria akceptacji

1. `npm ci && npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → kod 0; `ci.yml` zielone na SHA z pakietu.
2. Testy z tabeli niżej istnieją i są zielone.
3. `grep -rnE "parseFloat|\* ?100\b" src/ui src/app --include=*.ts --include=*.tsx` → brak wyników.
4. Ręcznie na `npm run preview`: dodanie dwóch wycen pozycji, poprawka jednej i usunięcie drugiej; bieżąca wartość i data przy pozycji zmieniają się zgodnie z historią; stan zostaje po przeładowaniu. Dowód: opis w raporcie.

| Plik testu | Przypadek | Oczekiwane |
| ---------- | --------- | ---------- |
| `money.test.ts` | `formatAmountInput(123456)`, `(-5)`, `(0)`, `(100)` | `'1234,56'`, `'-0,05'`, `'0,00'`, `'1,00'` |
|  | round-trip `parseAmountInput(formatAmountInput(x))` dla `x` ∈ {0, 1, -1, 99, 123456, -987654321} | `ok(x)` |
| `dates.test.ts` | `formatIsoDate('2026-12-19')`, `('2026-01-05')` | `'19.12.2026'`, `'05.01.2026'` |
| `capitalService.test.ts` (`today` = `'2026-12-19'`) | `addValuation(h, { date: '2026-12-19', amountMinor: 150000 })` | `ok`; `currency: 'PLN'`, `holdingId: h`, `createdAt === updatedAt` |
|  | `addValuation` z `date: '2026-12-20'` | `err` z `{ field: 'date', code: 'futureDate' }`; nic nie zapisane |
|  | `addValuation` z `amountMinor: -20000` | `ok` (D6) |
|  | `addValuation` dla pozycji zarchiwizowanej albo w zarchiwizowanej klasie | `err([{ field: 'holdingId', code: 'required' }])` |
|  | `addValuation('nie-ma', …)` | `NotFoundError` |
|  | `updateValuation` istniejącej | nowa kwota i data; `id`, `holdingId`, `createdAt` bez zmian; `updatedAt` nowy |
|  | `updateValuation('nie-ma', …)`, `deleteValuation('nie-ma')` | `NotFoundError` |
|  | `deleteValuation` | wycena znika z `listValuations({ holdingId })`, inne zostają |
| `CapitalProvider.test.tsx` | `useValuations({ holdingId })` po `addValuation` przez serwis z kontekstu | re-render z nową wyceną |
|  | zmiana `holdingId` w `useValuations` | najpierw `undefined`, potem lista drugiej pozycji (bez listy pierwszej pomiędzy) |
| `ValuationsPanel.test.tsx` (przez `<App dbName>`) | pozycja bez wycen | „Brak wyceny” w wierszu, „Brak wycen tej pozycji.” w panelu |
|  | wpisanie „1 234,56”, data dzisiejsza, „Zapisz wycenę” | w wierszu `1234,56 zł` (po normalizacji spacji) i „z dnia {dziś}”; pole kwoty puste i z fokusem |
|  | kwota „12,345” | „Maksymalnie 2 miejsca po przecinku.” pod polem; brak nowego wpisu |
|  | kwota „abc” | „Wpisz kwotę, np. 1 234,56.” |
|  | dwie wyceny: 2026-12-01 (1000,00) i 2026-12-10 (1200,00) | wiersz pokazuje `1200,00 zł` z 10.12.2026; historia: 10.12 nad 01.12 |
|  | edycja wpisu 10.12 na 900,00 | wiersz pokazuje `900,00 zł`; fokus wraca do „Edytuj” |
|  | „Usuń” → „Potwierdź usunięcie” dla 10.12 | wiersz pokazuje `1000,00 zł` z 01.12.2026 |
|  | „Usuń” → „Anuluj” | wpis zostaje |
|  | wycena ujemna −200,00 | wiersz ma klasę `value-negative`, tekst `-200,00 zł` |
|  | serwis rzuca przy zapisie (mock) | komunikat `role="alert"`, brak nieobsłużonej obietnicy |
|  | ponowny render z tą samą bazą | historia i bieżąca wartość bez zmian |

## Review Focus

- Data „dzisiaj” liczona lokalnie (test: `now` = `'2026-12-19T23:30:00.000Z'` przy strefie Europe/Warsaw nie może blokować wyceny z 20.12, jeśli `today()` zwraca `'2026-12-20'`; dlatego `today` jest osobną zależnością, a nie pochodną `now`).
- Brak floatów w ścieżce kwoty: tekst → `parseAmountInput` → grosze → `formatMoney`/`formatAmountInput`.
- Kolejność historii i wybór bieżącej wyceny spójne z `latestValuation` przy wielu wpisach tego samego dnia.
- Dostępność panelu: `aria-expanded`/`aria-controls`, fokus po dodaniu, edycji i usunięciu.
