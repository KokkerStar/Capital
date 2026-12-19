# T06 — Wyceny pozycji: plan wdrożenia

> **Dla Budowniczego:** realizuj zadania po kolei, odhaczając `- [ ]`. Gałąź `t06-valuations-ui` od świeżego `main`. Na końcu PR z raportem i pakietem przekazania wg `AGENTS.md`.

**Cel:** przy pozycji widać bieżącą wartość i datę wyceny; panel „Wyceny” pozwala dodać, poprawić i usunąć wycenę, z historią od najnowszej.

**Architektura:** domena dostaje dwie funkcje formatujące i kod `futureDate`; `capitalService` dostaje 4 metody i zależność `today`; `CapitalProvider` opakowuje nowe komendy (podbicie `version`) i udostępnia `useValuations`. W UI `HoldingItem` liczy bieżącą wartość z `latestValuation` na liście wycen pozycji i rozwija `ValuationsPanel`; `ValuationForm` obsługuje dodawanie i edycję.

**Stack:** jak w T05 (React 19, Vitest 5 `node` + `dom`, Testing Library + user-event, `fake-indexeddb`).

**Spec:** [`T06-valuations-ui.md`](T06-valuations-ui.md)

## Global Constraints

- Bez nowych zależności npm.
- Kwoty tylko przez `parseAmountInput` / `formatAmountInput` / `formatMoney`; zero `parseFloat` i `* 100` w `src/ui` i `src/app`.
- `now`, `newId`, `today` jako domyślne `AppDeps` wyłącznie w `src/app/capitalService.ts`.
- `src/ui/**` importuje tylko `react`, `../app`, `../domain`.
- Każde wywołanie serwisu w nowych komponentach UI w `try/catch` z komunikatem `role="alert"`.
- Testy UI liczą „dzisiaj” lokalnie własną funkcją pomocniczą w pliku testu (`getFullYear/getMonth/getDate`, dopełnienie zerami); nie importują niczego ze `storage/`.

## Review Focus

1. `today` niezależne od `now`: test serwisu z `now: () => '2026-12-19T23:30:00.000Z'` i `today: () => '2026-12-20'` akceptuje wycenę z `2026-12-20` (Task 2).
2. Wiele wycen tego samego dnia: bieżąca w wierszu i pierwsza w historii to ta z najnowszym `createdAt` (Task 2 i Task 5).
3. Zmiana `holdingId` w `useValuations` nie pokazuje listy poprzedniej pozycji (Task 3).
4. Usunięcie ostatniej wyceny zmienia wiersz na „Brak wyceny”, a fokus trafia do pola kwoty (Task 5).
5. Wyjątek serwisu w formularzu: komunikat `role="alert"`, brak `unhandledrejection` (Task 5; w teście `vi.spyOn(service, 'addValuation').mockRejectedValueOnce(new Error('x'))` przez komponent pomocniczy albo mock modułu `../app` jak w T05).

---

### Task 1: Domena — `formatAmountInput`, `formatIsoDate`, `futureDate` (TDD)

**Files:**
- Modify: `src/domain/shared/money.ts`, `src/domain/shared/money.test.ts`, `src/domain/shared/dates.ts`, `src/domain/shared/dates.test.ts`, `src/domain/capital/validation.ts`, `src/domain/index.ts`

**Interfaces:**
- Produces: `formatAmountInput(amountMinor: number): string`; `formatIsoDate(date: IsoDate, locale = 'pl-PL'): string`; `ValidationCode` z `'futureDate'`.

- [ ] **Step 1: Testy (czerwone)** — wiersze `money.test.ts` i `dates.test.ts` z tabeli specyfikacji (w tym round-trip dla `{0, 1, -1, 99, 123456, -987654321}`).
- [ ] **Step 2:** `npm test -- src/domain` → FAIL.
- [ ] **Step 3:** `formatAmountInput` na liczbach całkowitych: znak, `Math.trunc(abs / 100)` jako część całkowita, `abs % 100` dopełnione do 2 cyfr, separator `,`. Wejście nie-safe-integer → `RangeError`. `formatIsoDate`: `Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' })` na `new Date(\`${date}T00:00:00Z\`)`; niepoprawna data (`!isIsoDate`) → `RangeError`.
- [ ] **Step 4:** `npm test -- src/domain` → PASS; `grep` z kryterium 3 T03 nadal pusty. Commit `feat(t06): domain amount input and date formatting`.

### Task 2: `capitalService` — wyceny (TDD)

**Files:**
- Modify: `src/app/capitalService.ts`, `src/app/capitalService.test.ts`

**Interfaces:**
- Consumes: `listValuations`, `putValuation`, `deleteValuation`, `getHolding`, `getAssetClass` (z `'../storage'`), `validateValuation`.
- Produces: `AppDeps.today`, `ValuationDraft`, metody `listValuations`, `addValuation`, `updateValuation`, `deleteValuation` dokładnie wg specyfikacji. `resolveAppDeps` uzupełnia `today`.

- [ ] **Step 1: Testy (czerwone)** — wiersze `capitalService.test.ts` z tabeli specyfikacji (deps: `today: () => '2026-12-19'`) oraz Review Focus 1 i 2 (dwie wyceny tego samego dnia, różny `createdAt` z `now`).
- [ ] **Step 2:** `npm test -- src/app/capitalService` → FAIL.
- [ ] **Step 3:** Implementacja. Domyślne `today`:

```ts
const localToday = (): IsoDate => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
```

  Kolejność sprawdzeń w `addValuation`: istnienie pozycji (`NotFoundError`) → aktywność pozycji i klasy (`holdingId/required`) → `validateValuation` z walutą pozycji + `futureDate` (porównanie `compareIsoDate(date, today()) > 0`, tylko gdy data poprawna); wszystkie issues zebrane naraz.
- [ ] **Step 4:** `npm test -- src/app/capitalService` → PASS. Commit `feat(t06): valuation use-cases`.

### Task 3: `CapitalProvider` — opakowanie i `useValuations` (TDD)

**Files:**
- Modify: `src/app/CapitalProvider.tsx`, `src/app/CapitalProvider.test.tsx`, `src/app/index.ts`

**Interfaces:**
- Produces: `useValuations(opts?: { holdingId?: string }): Valuation[] | undefined`; eksport `useValuations` i typu `ValuationDraft` z `src/app/index.ts`. `useMemo` dla `resolvedDeps` uwzględnia `today`.

- [ ] **Step 1: Testy (czerwone)** — wiersze `CapitalProvider.test.tsx` z tabeli specyfikacji (Review Focus 3: zapisuj kolejne wartości hooka w tablicy i sprawdź, że między listą pozycji A a listą pozycji B jest `undefined`).
- [ ] **Step 2:** FAIL → implementacja: w efekcie `useValuations` na starcie `setItems(undefined)`, flaga `cancelled` jak w T05; opakowanie `addValuation`/`updateValuation` (bump przy `ok`) i `deleteValuation` (bump po sukcesie).
- [ ] **Step 3:** `npm test -- src/app` → PASS, bez ostrzeżeń `act(...)`. Commit `feat(t06): valuations hook`.

### Task 4: `ValuationForm` i teksty

**Files:**
- Create: `src/ui/ValuationForm.tsx`
- Modify: `src/ui/texts.ts`, `src/ui/styles.css`

**Interfaces:**
- Produces:

```ts
interface ValuationFormProps {
  initialAmount?: string;            // tekst do pola, np. z formatAmountInput
  initialDate: IsoDate;
  maxDate: IsoDate;                  // dzisiaj
  submitLabel: string;
  autoFocusAmount?: boolean;
  resetOnSuccess?: boolean;          // po sukcesie: kwota '', data = maxDate, fokus na kwocie
  onSubmit: (draft: ValuationDraft) => Promise<CommandResult<Valuation>>;
  onCancel?: () => void;             // Escape i „Anuluj”
}
export function ValuationForm(props: ValuationFormProps): JSX.Element;
```

  W `texts.ts`: etykiety „Kwota (PLN)”, „Data”, „Zapisz wycenę”, „Wyceny”, „Brak wyceny”, „z dnia”, „Brak wycen tej pozycji.”, „Usuń”, „Potwierdź usunięcie”, komunikat wyjątku; `amountErrorMessage(code: AmountParseError): string`; `validationMessage` obsługuje `invalidDate` i `futureDate`; `itemLabel` lub nowa funkcja dla „Wyceny pozycji {nazwa}”, „Edytuj wycenę z {data}”, „Usuń wycenę z {data}”.

- [ ] **Step 1:** Implementacja formularza: `parseAmountInput` przed wywołaniem `onSubmit`; błąd parsowania → komunikat pod kwotą, bez wywołania serwisu; `try/catch` wokół `onSubmit` → komunikat `role="alert"`; `aria-describedby`/`aria-invalid` jak w T05; `<input type="date" max={maxDate}>`.
- [ ] **Step 2:** `npm run typecheck && npm run lint` → 0. Commit `feat(t06): valuation form`.

### Task 5: `ValuationsPanel` i wiersz pozycji (TDD)

**Files:**
- Create: `src/ui/ValuationsPanel.tsx`, `src/ui/ValuationsPanel.test.tsx`
- Modify: `src/ui/HoldingItem.tsx` (opcjonalnie `src/ui/ClassesScreen.tsx`)

**Interfaces:**
- Consumes: `useValuations`, `useCapitalService` z `../app`; `latestValuation`, `formatMoney`, `formatIsoDate`, `formatAmountInput` z `../domain`; `ValuationForm`.
- Produces: `export function ValuationsPanel(props: { holding: Holding; panelId: string }): JSX.Element`.

- [ ] **Step 1: Testy (czerwone)** — przez `<App dbName={unique} />` i `userEvent`: wszystkie wiersze `ValuationsPanel.test.tsx` z tabeli specyfikacji oraz Review Focus 2, 4 i 5. Kwoty porównuj po normalizacji spacji (`/[\u00A0\u202F]/g → ' '`).
- [ ] **Step 2:** `npm test -- src/ui` → FAIL.
- [ ] **Step 3:** Implementacja: `HoldingItem` woła `useValuations({ holdingId })`, wylicza bieżącą wartość przez `latestValuation`, pokazuje kwotę (klasa `value-negative` dla `< 0`) i datę albo „Brak wyceny”; przycisk „Wyceny” z `aria-expanded`/`aria-controls={panelId}`. Panel: `ValuationForm` (nowa) + lista posortowana malejąco (data, potem `createdAt`), edycja inline i dwuetapowe usuwanie ze stanem `confirmingId`.
- [ ] **Step 4:** Pełny zestaw: `npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → 0; `grep -rnE "parseFloat|\* ?100\b" src/ui src/app --include=*.ts --include=*.tsx` → pusto.
- [ ] **Step 5:** Ręcznie `npm run build && npm run preview`: kryterium 4 ze specyfikacji; opis w raporcie. Commit `feat(t06): valuations panel`, push, PR z raportem i pakietem przekazania do Architekta.
