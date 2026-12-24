# T33 — Propozycja planu na kolejny rok

## Status

`proposed` · pomysł Człowieka z 2026-12-24. Czeka na wybór przelicznika (D35) i akceptację; wdrożenie po `approved`.

## Cel

Użytkownik tworzy plan na kolejny rok z planu bieżącego: podaje zmianę w procentach, widzi propozycję przed zapisem, a potem poprawia pojedyncze komórki tak jak dziś.

## Kontekst

- `PLAN.md` §5 (reguły 1–3), §8: D15, D16, D18, D28–D30, D33, **D35**.
- Dziś nowy rok zaczyna się pusty: kwoty trzeba wpisać ręcznie albo zaimportować (T27, T28).
- Do ponownego użycia: `buildPlanGrid` (sumy i „Do rozdysponowania”), `parseAmountInput` (procent z 2 miejscami po przecinku = punkty bazowe), `commitPlanEntries` (zapis całość albo nic).

## Przelicznik (D35)

| Wariant | Działanie | Ocena |
| ------- | --------- | ----- |
| **A. Procent na grupę + korekta kategorii** | osobno Wpływy, Wydatki, Oszczędności; kategoria może mieć własny procent | rekomendowany: trzy pola wystarczą na start, a np. czynsz można ustawić osobno |
| B. Jeden procent na cały plan | jedno pole | najprostszy, ale podwyżka wpływów i inflacja wydatków rzadko są równe |
| C. Procent z wykonania | aplikacja liczy `wykonanie / plan` dla każdej kategorii | wymaga pełnego roku transakcji; jednorazowy wydatek zawyża cały kolejny rok |

Dalsza część opisuje wariant A. Wybór B albo C zmienia specyfikację przed `approved`.

## Zachowanie

1. W „Budżet → Plan”, gdy oglądany rok R ma kwoty w aktywnych kategoriach, jest przycisk „Zaproponuj plan na {R+1}”. Otwiera panel w miejscu tabeli; „Anuluj” wraca bez zmian.
2. Na górze trzy pola „Zmiana w %”: Wpływy, Wydatki, Oszczędności, startowo 0. Wartość ujemna zmniejsza plan.
3. Niżej tabela w grupach:

   | Kategoria | Zmiana | Plan R+1 |
   | --------- | ------ | -------- |
   | nazwa, pod nią „{R}: kwota roczna” | pole %, puste = procent grupy (widoczny jako podpowiedź) | nowa kwota roczna |

4. Pod tabelą „Do rozdysponowania” dla całego roku i lista miesięcy, w których jest ujemne. To ostrzeżenie, nie blokada.
5. „Zapisz plan na {R+1}” zapisuje i przechodzi do widoku całego roku R+1.

| Przypadek | Wynik |
| --------- | ----- |
| Przeliczenie | każdy miesiąc osobno: `kwota × (100% + zmiana)`, do grosza, połówki w górę; rozkład miesięcy zostaje (np. ubezpieczenie tylko w marcu) |
| Kwoty wpisane już w R+1 | zostają; propozycja wypełnia tylko puste komórki |
| Zaznaczone „Zastąp kwoty już wpisane w {R+1}” | nadpisuje je; pole widoczne tylko, gdy jest co zastąpić, z liczbą kwot; przed zapisem pobiera się kopia JSON (jak D30) |
| Sumy w podglądzie | liczone z planu po zapisie, razem z kwotami, które zostają |
| Pusta komórka w R | nic nie zmienia w R+1 |
| Wynik 0 (np. −100%) | wpis nie powstaje; kwota już wpisana w R+1 zostaje, także przy „Zastąp” |
| Kategoria zarchiwizowana | pominięta; informacja, ile takich kategorii pominięto |
| Procent poza −100…1000, więcej niż 2 miejsca po przecinku, tekst | błąd przy polu, zapis zablokowany |
| Wynik poza bezpiecznym zakresem liczb | komunikat, zapis zablokowany |
| Nie ma nic do zapisania | przycisk zapisu nieaktywny z wyjaśnieniem |
| Błąd zapisu | baza bez zmian, komunikat, panel zostaje otwarty |

Procenty nie są zapamiętywane po zapisie. Poza zakresem: zaokrąglanie do pełnych złotych, inny rok źródłowy niż R, liczenie z wykonania, cofanie zapisu.

## Kontrakty

```ts
// src/domain/budget/proposal.ts — czyste funkcje, bez Date.now()
export interface PlanProposalRates {
  /** Punkty bazowe: 350 = +3,5%. */
  kinds: Readonly<Record<BudgetKind, number>>;
  /** Własny procent kategorii; brak = procent grupy. */
  categories: ReadonlyMap<string, number>;
}

export interface PlanProposalAmount {
  categoryId: string;
  month: IsoMonth;
  amountMinor: number; // > 0
}

export interface PlanProposal {
  /** Kwoty do zapisania w roku docelowym. */
  amounts: PlanProposalAmount[];
  /** Ile kwot roku docelowego propozycja zastępuje albo mogłaby zastąpić. */
  conflicts: number;
  skippedArchived: number;
}

export function applyRateBp(amountMinor: number, rateBp: number): Result<number, 'outOfRange'>;

export function buildPlanProposal(input: {
  sourceYear: number;
  categories: readonly BudgetCategory[];
  sourceEntries: readonly BudgetPlanEntry[];
  targetEntries: readonly BudgetPlanEntry[];
  rates: PlanProposalRates;
  replaceExisting: boolean;
}): Result<PlanProposal, 'invalidRate' | 'outOfRange'>;

// src/app/capitalService.ts — zapis po id kategorii, przez commitPlanEntries
commitPlanProposal(input: {
  year: number;
  amounts: readonly PlanProposalAmount[];
}): Promise<Result<{ entries: number }, 'invalidDraft' | 'nothingToSave'>>;
```

## Pliki

```
src/domain/budget/proposal.ts (nowy), src/domain/index.ts
src/app/capitalService.ts, CapitalProvider.tsx, index.ts
src/ui/BudgetPlanProposal.tsx (nowy), budgetPlanProposalData.ts (nowy)
src/ui/BudgetPlanSection.tsx, texts.ts, styles.css
testy obok zmienianych plików; PLAN.md; status T33
```

## Ograniczenia

- Schemat IndexedDB i format kopii bez zmian. Bez nowych zależności. Dane testowe syntetyczne.
- Mnożenie na liczbach całkowitych (`BigInt`), bez float.

## Kryteria akceptacji

1. lint, format:check, typecheck, test, build → 0; CI zielone.
2. Testy domeny: 1000,00 zł i +3,5% → 1035,00 zł; 0,10 zł i +5% → 0,11 zł; 0% → identyczna kwota; −100% → brak wpisu; własny procent kategorii wygrywa z procentem grupy; grudzień R trafia do grudnia R+1.
3. Kwota wpisana wcześniej w R+1 zostaje bez zaznaczenia „Zastąp”, a po zaznaczeniu dostaje nową wartość.
4. Sumy i „Do rozdysponowania” w podglądzie są równe tym w Planie roku R+1 po zapisie. Rok R bez zmian.
5. Błąd w połowie zapisu → plan R+1 bez zmian.
6. 360 px: panel bez poziomego przewijania strony i tabeli dla kwot do 999 999,99 zł; działa z klawiatury.
