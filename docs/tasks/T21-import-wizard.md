# T21 — Kreator importu transakcji (UI)

## Status

`approved` · zaakceptowane przez Człowieka 2026-12-24 (razem z D24) · plan: [`T21-import-wizard.plan.md`](T21-import-wizard.plan.md)

## Cel

Użytkownik importuje transakcje z pliku `.xlsx` albo `.csv` w zakładce **Budżet → Import**. Wybiera plik, arkusz i kolumny, decyduje o kategoriach i widzi raport błędów. Przed zapisem aplikacja pobiera kopię zapasową, a każdą paczkę importu da się później cofnąć z tej samej zakładki. To ostatnie zadanie Etapu 3.

## Kontekst

- [`PLAN.md`](../../PLAN.md): §1 Etap 3; §8 D21, D22, D23, **D24**.
- Gotowe API: `parseImportFile` (T18); `guessColumnMapping`, `isMappingComplete`, `suggestCategoryResolutions`, `categoryKeyId`, `buildTransactionImport` (T19); `exportBackup`, `commitTransactionImport`, `undoImportBatch`, `useImportBatches` (T20).
- Wzorce UI: `BudgetScreen` (zakładki), `BackupScreen` (`downloadJsonFile`, wybór pliku), `BudgetTransactionsSection` (formularze, komunikaty).
- Poza zakresem: import planu i ustawień (D22), zapamiętywanie mapowań między importami.

## Kroki kreatora

Jeden ekran, sekcje odsłaniane po kolei; każda zmiana wcześniejszej sekcji przelicza raport.

1. **Plik.** Pole pliku (`accept=".xlsx,.csv"`). Błędy `ImportParseError` → komunikat po polsku (zły typ, ponad 10 MB, nie da się odczytać, brak danych).
2. **Arkusz.** Lista arkuszy, gdy jest ich więcej niż jeden. Domyślnie pierwszy arkusz, w którym `guessColumnMapping` znajduje nagłówek.
3. **Kolumny.** Wiersz nagłówka (1–20) i lista wyboru dla każdego pola: Data, Rodzaj, Kategoria, Kwota, Opis (opcjonalny). Opcje: „— brak —” oraz kolumny jako „A: Date”, „B: Type” (litera + treść nagłówka). Wartości startowe z `guessColumnMapping`. Niepełne mapowanie (`isMappingComplete`) → komunikat i brak dalszych sekcji.
4. **Kategorie.** Tabela kluczy z raportu: rodzaj, nazwa z pliku, liczba wierszy; wybór: „Utwórz nową”, „Pomiń wiersze”, albo aktywna kategoria tego samego rodzaju. Wartości startowe z `suggestCategoryResolutions`. Kreator trzyma **pełną mapę** decyzji i przekazuje ją do zapisu.
5. **Raport.** Kafelki: wiersze z danymi, poprawne, błędne, pominięte, duplikaty. Lista błędów: „Wiersz 12: Kwota: musi być większa od zera”, pierwsze 50, potem „…i jeszcze N”. Pola wyboru: „Pomiń duplikaty istniejących transakcji (N)” (domyślnie zaznaczone) i „Zamień kwoty ujemne na dodatnie” (domyślnie odznaczone, D24).
6. **Zapis.** Przycisk „Importuj N transakcji”, nieaktywny przy N = 0. Gdy są błędne wiersze, obok przycisku jest tekst „M wierszy z błędami zostanie pominiętych”. Po kliknięciu aplikacja:
   - pobiera kopię (`exportBackup` + `downloadJsonFile`);
   - wywołuje `commitTransactionImport` z `backupRef` = nazwą tej kopii;
   - przy sukcesie pokazuje komunikat z liczbą transakcji, nowych kategorii i nazwą kopii, a potem czyści kreator;
   - przy `staleCategories` pokazuje komunikat, odświeża sugestie i zostaje na kroku 4.

**Paczki importu** (pod kreatorem): lista z `useImportBatches`, czyli data i godzina, plik, liczba transakcji i kategorii, nazwa kopii. Przycisk „Cofnij import” otwiera potwierdzenie w miejscu: „Usunie N transakcji z tej paczki, także te zmienione później ręcznie. Kategorie używane poza paczką zostaną.” → „Tak, cofnij” / „Anuluj”. Wynik: komunikat z liczbami z `undoImportBatch`.

## Kontrakty

- D24, zmiana w domenie: `buildTransactionImport` dostaje opcjonalne `absoluteAmounts?: boolean`. Gdy `true`, kwota ujemna jest brana bez znaku; 0 nadal daje `mustBePositive`. `parseImportAmount(cell, { absolute?: boolean })`.
- `src/ui/budgetImportData.ts` (czyste funkcje, testy): `columnOptions(sheet, headerRow)`, `issueMessage(issue)`, `resolutionOptions(key, categories)`, `defaultSheetIndex(workbook)`, `parseErrorMessage(error)`.
- Zakładka: `BudgetTab` + `'import'`. Kolejność: Pulpit, Kategorie, Plan, Transakcje, Import, Ustawienia.

## Pliki

```
PLAN.md                                     (D24, T20 done)
docs/tasks/T20-import-commit.md             (status done)
docs/tasks/T21-import-wizard.md             (ten plik)
src/domain/import/cells.ts                  + cells.test.ts
src/domain/import/transactions.ts           + transactions.test.ts
src/ui/budgetImportData.ts                  + budgetImportData.test.ts   (nowe)
src/ui/BudgetImportSection.tsx              + BudgetImportSection.test.tsx (nowe)
src/ui/BudgetScreen.tsx                     + BudgetScreen.test.tsx
src/ui/texts.ts
src/ui/styles.css
```

## Ograniczenia

- `ui/` importuje tylko `app/` i `domain/`. W testach UI `parseImportFile` jest mockowany (`vi.mock('../app', …)`, bo jsdom nie ma Workera); reszta przepływu jest prawdziwa (IndexedDB przez `fake-indexeddb`).
- Układ działa od 360 px: tabele kategorii i błędów przewijają się w poziomie we własnym kontenerze, bez poziomego przewijania strony.
- Fixtures i zrzuty ekranu tylko z syntetycznymi danymi.

## Kryteria akceptacji

1. `npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → kod 0; CI zielone.
2. Testy:

| Plik testu | Przypadek | Oczekiwane |
| ---------- | --------- | ---------- |
| `cells.test.ts`, `transactions.test.ts` | `absoluteAmounts` | `-12,50` → 1250 groszy; `0` nadal błąd |
| `budgetImportData.test.ts` | opcje kolumn, komunikaty błędów, opcje kategorii, domyślny arkusz | jak w opisie kroków |
| `BudgetImportSection.test.tsx` | pełny przepływ: plik → zapis | kopia pobrana przed zapisem, komunikat sukcesu, transakcje widoczne w zakładce Transakcje |
|  | błędny plik / niepełne mapowanie / zmiana kategorii na „Pomiń” | komunikat / brak raportu / liczby w raporcie się zmieniają |
|  | cofnięcie paczki z potwierdzeniem | paczka znika, transakcje usunięte |
| `BudgetScreen.test.tsx` | kolejność zakładek | Import przed Ustawieniami |

3. E2E (Playwright na `vite preview`, 360 i 1280 px):
   - syntetyczny `.xlsx` (arkusz z tytułem, nagłówkiem i wierszami: poprawne, z błędem, duplikat) przechodzi przez cały kreator;
   - liczby w raporcie są zgodne z plikiem, kopia jest pobrana;
   - cofnięcie przywraca stan sprzed importu;
   - brak poziomego przewijania strony, brak zapytań zewnętrznych.

## Review Focus

- Kolejność: kopia pobrana zanim zapis się zacznie.
- Raport przeliczany po każdej zmianie mapowania i decyzji o kategorii.
- Czytelność komunikatów błędów i potwierdzenia cofnięcia.
