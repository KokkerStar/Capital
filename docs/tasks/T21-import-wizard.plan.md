# T21 — plan wdrożenia

Spec: [`T21-import-wizard.md`](T21-import-wizard.md). Każdy krok: czerwony test → kod → testy danego katalogu i `npm run typecheck` zielone; jeden commit na krok.

## Mapa plików

| Plik | Odpowiedzialność |
| ---- | ---------------- |
| `src/domain/import/cells.ts`, `transactions.ts` | opcja `absolute` / `absoluteAmounts` (D24) |
| `src/ui/budgetImportData.ts` | czyste funkcje: opcje kolumn, komunikaty, opcje kategorii, domyślny arkusz |
| `src/ui/texts.ts` | `importTexts` + funkcje tekstów z liczbami (`pluralPl`) |
| `src/ui/BudgetImportSection.tsx` | stan kreatora, sekcje, zapis, lista paczek, cofanie |
| `src/ui/BudgetScreen.tsx` | zakładka „Import” |
| `src/ui/styles.css` | układ sekcji, przewijane tabele, potwierdzenie |

## Kroki

1. **Domena: kwoty ujemne.** `parseImportAmount(cell, { absolute })`, `buildTransactionImport({ absoluteAmounts })`. **Gotowe, gdy:** nowe przypadki zielone, stare bez zmian.
2. **Dane UI.** `budgetImportData.ts` z testami: `columnOptions` (litera kolumny + nagłówek, pusty nagłówek → sama litera), `issueMessage` (pole + kod → zdanie), `resolutionOptions` (utwórz / pomiń / aktywne kategorie rodzaju, alfabetycznie), `defaultSheetIndex`, `parseErrorMessage`. **Gotowe, gdy:** testy zielone.
3. **Zakładka i szkielet.** `BudgetTab` + `'import'`, pole pliku i komunikaty błędów pliku; mock `parseImportFile` w teście. **Gotowe, gdy:** test kolejności zakładek i błędnego pliku zielony.
4. **Arkusz, kolumny, kategorie, raport.** Stan: `workbook`, `sheetIndex`, `mapping`, `resolutions` (pełna mapa, uzupełniana sugestiami dla nowych kluczy), `skipDuplicates`, `absoluteAmounts`; raport z `useMemo` przez `buildTransactionImport` z kategoriami i transakcjami z hooków. **Gotowe, gdy:** testy niepełnego mapowania i zmiany kategorii na „Pomiń” zielone.
5. **Zapis i paczki.** Kopia (`exportBackup` + pobranie) → `commitTransactionImport`; obsługa `staleCategories`; lista `useImportBatches`; cofnięcie z potwierdzeniem w miejscu. **Gotowe, gdy:** test pełnego przepływu i cofnięcia zielony.
6. **Style i weryfikacja.** CSS; lint, format:check, typecheck, test, build; E2E 360 i 1280 px na syntetycznym `.xlsx` (`/tmp`, poza repo), zrzut 360 px do wątku. **Gotowe, gdy:** wszystko kod 0 i E2E zgodne z kryterium 3.

## Review Focus

- Pobranie kopii przed `commitTransactionImport` (kolejność wywołań w teście).
- Brak poziomego przewijania strony na 360 px.
