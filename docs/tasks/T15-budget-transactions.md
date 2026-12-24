# T15 — Rejestr transakcji budżetu

## Status

`proposed` · czeka na akceptację Człowieka (razem z decyzją D19 w [`PLAN.md`](../../PLAN.md) §8) · plan zostanie dopisany po akceptacji

## Cel

Użytkownik zapisuje w zakładce „Transakcje” wpływy, wydatki i oszczędności. Widzi listę z jednego miesiąca, saldo narastające przy każdej pozycji, datę efektywną dla przesuniętych wpływów i podsumowanie miesiąca. Może filtrować listę po rodzaju i kategorii, edytować i usuwać pozycje.

## Kontekst

- [`PLAN.md`](../../PLAN.md): §5 „Budget Tracking”, reguły 4, 5 i 7; §8 D14, D15, D16, D17, **D19 (proponowana w tym PR)**.
- Na `main`:
  - `src/domain/budget/` (`validateTransaction`, `buildLedger`, `effectiveDate`, `balanceAt`, `periodTotals`, `periodRange`);
  - `shared/money.ts` (`parseAmountInput`, `formatMoney`), `shared/dates.ts`;
  - `src/storage/` (`listTransactions`, `getTransaction`, `putTransaction`, `deleteTransaction`);
  - `src/app/` (wzorzec z T13–T14, `useBudgetSettings`, `useBudgetCategories`, `useToday`);
  - `src/ui/` (`ValuationForm`/`ValuationsPanel` jako wzorzec formularza kwoty, daty i usuwania z potwierdzeniem; `BudgetScreen` z zakładkami).
- Poza zakresem: pulpit budżetu i wykonanie vs plan (T17), powiązanie z kapitałem (T16), import (T18+).

## Kontrakty

### App

`src/app/capitalService.ts`, nowe metody `CapitalService`:

```ts
export type TransactionDraft = {
  date: IsoDate;
  kind: BudgetKind;
  categoryId: string;
  amountMinor: number;
  details?: string;
};

listTransactions(opts?: { from?: IsoDate; to?: IsoDate }): Promise<Transaction[]>;   // kolejność D14
addTransaction(input: TransactionDraft): Promise<BudgetCommandResult<Transaction>>;
updateTransaction(id: string, input: TransactionDraft): Promise<BudgetCommandResult<Transaction>>;
deleteTransaction(id: string): Promise<void>;
```

Reguły:

- Walidacja `validateTransaction({ ...input, currency: BASE_CURRENCY }, category)` (kody: `invalidDate`, `required`, `kindMismatch`, `invalidAmount`, `mustBePositive`, `tooLong`).
- `addTransaction`: kategoria musi istnieć i być aktywna; inaczej `err([{ field: 'categoryId', code: 'required' }])`. `details` po `trim`; puste nie jest zapisywane.
- `updateTransaction`: brak rekordu → `NotFoundError`. Kategoria musi być aktywna **albo** równa obecnej kategorii transakcji (D19). Zachowuje `id`, `createdAt`, `importBatchId`; nowe `updatedAt`. Usunięcie `details` (puste pole) usuwa pole z rekordu.
- `deleteTransaction`: brak rekordu → `NotFoundError`; usuwa trwale.
- Daty z przyszłości są dozwolone (D19).
- `CapitalProvider` podbija `version` po każdym `ok` i po `deleteTransaction`.

`CapitalProvider.tsx` + `index.ts`: hook `useTransactions(opts?: { to?: IsoDate }): Transaction[] | undefined` (klucz stanu: `service` + `to`).

### Dane widoku

`src/ui/budgetTransactionsData.ts` (czyste funkcje):

```ts
export interface TransactionRow {
  transaction: Transaction;
  category: BudgetCategory | undefined;
  effectiveDate: IsoDate;
  shifted: boolean;          // effectiveDate !== transaction.date
  signedMinor: number;       // + wpływ, − wydatek i oszczędność
  balanceMinor: number;      // saldo narastające (D14) po tej transakcji
}
export interface MonthView {
  month: IsoMonth;
  rows: TransactionRow[];    // transakcje z datą w `month`, po filtrach, kolejność D14
  totals: PeriodTotals;      // periodTotals(wszystkie, { kind: 'month', month }, shift) — bez filtrów
  closingBalanceMinor: number; // balanceAt(wszystkie, ostatni dzień miesiąca)
}
export function buildMonthView(input: {
  transactions: readonly Transaction[];        // wszystkie do końca miesiąca (lub więcej)
  categories: readonly BudgetCategory[];       // z archiwalnymi
  month: IsoMonth;
  shift: BudgetSettings['lateIncomeShift'];
  filter?: { kind?: BudgetKind; categoryId?: string };
}): MonthView;
```

- Saldo narastające pochodzi z `buildLedger` na **wszystkich** transakcjach. Filtry ukrywają wiersze, ale nie zmieniają sald (D19).
- Podsumowanie miesiąca liczy się bez filtrów, po dacie efektywnej (D15).

### UI

- `BudgetScreen.tsx`: zakładki w kolejności „Kategorie”, „Plan”, „Transakcje”, „Ustawienia”.
- `BudgetTransactionsSection.tsx` ma:
  - pasek miesiąca: „Poprzedni miesiąc” / „Następny miesiąc” (przyciski z etykietą) i nazwa, np. „grudzień 2026” (`aria-live="polite"`). Domyślnie miesiąc z `useToday()`.
  - podsumowanie (`<dl>`): „Wpływy”, „Wydatki”, „Oszczędności”, „Saldo miesiąca”, „Saldo na koniec miesiąca”. Ujemne kwoty mają `amount-negative`.
  - filtry: „Rodzaj” (`select`: Wszystkie, Wpływy, Wydatki, Oszczędności) i „Kategoria” (`select`: Wszystkie oraz kategorie wybranego rodzaju, z archiwalnymi oznaczonymi „(archiwum)”). Zmiana rodzaju zeruje kategorię.
  - przycisk „Dodaj transakcję”, który otwiera formularz nad listą.
  - listę (`ul`) wierszy: data (`dd.mm.rrrr`) i przy przesunięciu dopisek „liczone od dd.mm.rrrr”, nazwa kategorii z rodzajem, opis (jeśli jest), kwota ze znakiem (`+`/`−`, `formatMoney`), „Saldo: …”, przyciski „Edytuj” / „Usuń” z etykietą zawierającą datę, kategorię i kwotę. „Usuń” zamienia się w „Potwierdź usunięcie” i „Anuluj”, jak w wycenach.
  - pusty stan: „Brak transakcji w tym miesiącu.”; bez kategorii: „Dodaj kategorie w zakładce Kategorie, aby zapisywać transakcje.”.
- `TransactionForm.tsx` (dodawanie i edycja) ma pola:
  - „Data” (`type="date"`, domyślnie dziś przy dodawaniu);
  - „Rodzaj” (radio: Wpływ, Wydatek, Oszczędność; domyślnie Wydatek);
  - „Kategoria” (`select` aktywnych kategorii rodzaju; przy edycji także obecna kategoria, jeśli jest archiwalna);
  - „Kwota” (tekst, `parseAmountInput`);
  - „Opis (opcjonalnie)”.

  Formularz ma przyciski „Zapisz” / „Anuluj”, Escape anuluje. Błędy pól pojawiają się przy polach przez `texts.ts`: „Podaj poprawną datę.”, „Wybierz kategorię.”, „Wpisz kwotę większą od zera.”, komunikaty `amountErrorMessage` oraz „Opis może mieć najwyżej 500 znaków.”. Po dodaniu formularz się zamyka, a widok przechodzi na miesiąc daty transakcji.
- `styles.css`: wiersze listy zawijają się przy 360 px (kwota i saldo w osobnej linii), bez poziomego scrolla strony.

## Pliki

```
src/app/capitalService.ts                      + capitalService.test.ts
src/app/CapitalProvider.tsx                    + CapitalProvider.test.tsx
src/app/index.ts
src/ui/budgetTransactionsData.ts               + budgetTransactionsData.test.ts   (nowe)
src/ui/BudgetTransactionsSection.tsx           (nowy)
src/ui/TransactionForm.tsx                     (nowy)
src/ui/BudgetTransactionsSection.test.tsx      (nowy)
src/ui/BudgetScreen.tsx                        + BudgetScreen.test.tsx
src/ui/texts.ts
src/ui/styles.css
```

## Ograniczenia

- Bez nowych zależności, bez zmian w `domain/`, `storage/`, schemacie i formacie kopii.
- Kwoty w groszach; daty ISO; formatowanie dat przez istniejące helpery albo `Intl` z `pl-PL`, bez `Date.now()` w logice (dzisiejsza data z `useToday`).
- Fixtures syntetyczne („Wpływ A”, „Wydatek B”, „Oszczędność C”).
- TDD: app → dane widoku → UI.

## Kryteria akceptacji

1. `npm ci && npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → kod 0; `ci.yml` zielone na SHA z pakietu.
2. Testy z tabeli niżej istnieją i są zielone; dotychczasowe przechodzą (zmiana tylko w kolejności zakładek).
3. Scenariusz ręczny na `npm run preview` w szerokości 360 px i na desktopie:
   1. W ustawieniach włącz przesunięcie od 25. dnia.
   2. Dodaj kategorie „Wpływ A” i „Wydatek B”.
   3. W bieżącym miesiącu dodaj wpływ 5 000 z 10. dnia, wydatek 1 200,50 z 12. dnia i wpływ 1 000 z 28. dnia.
   4. Edytuj kwotę wydatku na 1 300.
   5. Usuń wpływ z 10. dnia.
   6. Przełącz miesiąc na następny i wróć.

   Oczekiwane:
   - wpływ z 28. dnia jest na liście bieżącego miesiąca z dopiskiem „liczone od 01.mm.rrrr”;
   - podsumowanie bieżącego miesiąca nie liczy go do wpływów, a następny miesiąc pokazuje go we „Wpływach”;
   - salda narastające się zgadzają;
   - strona nie ma poziomego scrolla.

   Dowód: opis i zrzut 360 px w raporcie.

| Plik testu | Przypadek | Oczekiwane |
| ---------- | --------- | ---------- |
| `capitalService.test.ts` | `addTransaction` poprawne (z `details` „ Opis ”) | rekord z `currency: 'PLN'`, `details: 'Opis'`, `createdAt = updatedAt` |
|  | `addTransaction` z kwotą 0 / kategorią innego rodzaju / zarchiwizowaną / nieistniejącą / datą `2026-02-30` | `err` z `mustBePositive` / `kindMismatch` na `kind` / `required` na `categoryId` / `required` na `categoryId` / `invalidDate` |
|  | data z przyszłości | `ok` |
|  | `updateTransaction` | zachowane `id`, `createdAt`, `importBatchId`; nowe `updatedAt`; puste `details` usuwa pole |
|  | `updateTransaction` w zarchiwizowanej obecnej kategorii / przeniesienie do innej zarchiwizowanej | `ok` / `err` `required` |
|  | `updateTransaction` / `deleteTransaction` nieistniejącego `id` | `NotFoundError` |
|  | `listTransactions({ from, to })` | zakres włączny, kolejność D14 |
| `CapitalProvider.test.tsx` | `useTransactions` po `addTransaction` i `deleteTransaction` | lista odświeżona |
| `budgetTransactionsData.test.ts` | transakcje z listopada i grudnia, widok grudnia | tylko grudniowe wiersze; saldo pierwszego grudniowego wiersza uwzględnia listopad |
|  | wpływ 28.12 przy przesunięciu od 25 | wiersz w grudniu z `shifted: true`, `effectiveDate` 2027-01-01; `totals.incomeMinor` grudnia bez niego; widok stycznia ma go w `totals`, ale nie w `rows` |
|  | filtr `kind: 'expense'` / `categoryId` | tylko pasujące wiersze; salda i `totals` jak bez filtra |
|  | `closingBalanceMinor` | `balanceAt` na ostatni dzień miesiąca |
|  | transakcja z kategorią, której nie ma na liście | `category: undefined`, wiersz jest |
| `BudgetTransactionsSection.test.tsx` | zakładka bez kategorii | komunikat o dodaniu kategorii |
|  | dodanie wydatku 1200,50 | wiersz z „−1200,50 zł” i saldem, podsumowanie „Wydatki” = 1200,50 zł, formularz zamknięty |
|  | błędy formularza: pusta kwota, „0”, bez kategorii | komunikaty przy polach; nic nie zapisane |
|  | zmiana rodzaju w formularzu | lista kategorii tylko tego rodzaju |
|  | edycja kwoty | nowa kwota i saldo w wierszu |
|  | „Usuń” → „Potwierdź usunięcie” | wiersz znika; „Anuluj” zostawia wiersz |
|  | wpływ z 28. przy przesunięciu od 25 (ustawienia zapisane w teście) | dopisek „liczone od 01.…” w wierszu |
|  | filtr rodzaju i kategorii | lista zawężona; podsumowanie bez zmian |
|  | „Następny miesiąc” / „Poprzedni miesiąc” | nazwa miesiąca się zmienia; pusty stan w pustym miesiącu |
| `BudgetScreen.test.tsx` | zakładki | kolejność „Kategorie”, „Plan”, „Transakcje”, „Ustawienia” |

## Review Focus

- Saldo narastające z wszystkich transakcji, niezależne od filtrów; podsumowanie po dacie efektywnej.
- Reguły kategorii przy dodawaniu i edycji (aktywne / obecna archiwalna), `kindMismatch`.
- Usuwanie z potwierdzeniem; przejście do miesiąca nowej transakcji.
- 360 px i dostępność: etykiety przycisków z datą, kategorią i kwotą, komunikaty przy polach.
