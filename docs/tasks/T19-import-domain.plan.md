# T19 — plan wdrożenia

Spec: [`T19-import-domain.md`](T19-import-domain.md). Każdy krok: najpierw czerwony test, potem kod, potem `npx vitest run src/domain/import` i `npm run typecheck` zielone; jeden commit na krok.

## Mapa plików

| Plik | Odpowiedzialność |
| ---- | ---------------- |
| `src/domain/import/types.ts` | nowe typy: `ImportField`, `ColumnMapping`, `ImportCategoryKey`, `CategoryResolution`, `ImportIssueCode`, `ImportRowIssue`, `ImportTransactionDraft`, `TransactionImportReport` |
| `src/domain/import/cells.ts` | `parseImportDate`, `parseImportAmount`, `parseImportKind` |
| `src/domain/import/mapping.ts` | aliasy nagłówków, `guessColumnMapping`, `isMappingComplete`, `REQUIRED_IMPORT_FIELDS` |
| `src/domain/import/categories.ts` | `normalizeCategoryName`, `categoryKeyId`, `suggestCategoryResolutions` |
| `src/domain/import/transactions.ts` | `buildTransactionImport` |
| `src/domain/index.ts` | eksporty |

## Kroki

0. **CSV zachowuje puste wiersze.** `parseCsv` zostawia puste wiersze na początku i w środku (jako `[null]`), usuwa tylko końcowe; tekst z samymi pustymi liniami nadal daje `[]`. **Gotowe, gdy:** nowy przypadek w `csv.test.ts` zielony, dotychczasowe też.
1. **Typy + komórki.** Typy z kontraktu w `types.ts`. `cells.ts`: daty (ISO, `D.M.YYYY` z separatorami `.`, `-`, `/`, serial Excela przez `Date.UTC(1899, 11, 30) + n dni`, walidacja `isIsoDate`), kwoty (liczba: `Math.round(x*100)` z tolerancją 1e-6; tekst: usunięcie `zł`/`PLN`/spacji/NBSP i `parseAmountInput`; ≤ 0 → `mustBePositive`), rodzaje (słownik aliasów, `toLocaleLowerCase('pl')`). **Gotowe, gdy:** przypadki z tabeli dla `cells.test.ts` zielone.
2. **Mapowanie.** Słownik aliasów → pole; ignorowane nagłówki Balance/Saldo/Effective Date/Data efektywna; skan pierwszych 20 wierszy, pierwszy z ≥ 3 polami; pierwsze wystąpienie pola wygrywa. `isMappingComplete`: wymagane pola obecne, indeksy unikalne. **Gotowe, gdy:** `mapping.test.ts` zielone.
3. **Kategorie.** `normalizeCategoryName` (trim, wielokrotne spacje → jedna); `categoryKeyId` = `kind + '\u0000' + nazwa.toLocaleLowerCase('pl')`; `suggestCategoryResolutions` dopasowuje tylko aktywne kategorie tego samego rodzaju. **Gotowe, gdy:** `categories.test.ts` zielone.
4. **Raport dry-run.** `buildTransactionImport`: iteracja po wierszach za nagłówkiem, `row = indeks + 1`; puste → `empty`; klucz kategorii zbierany przed walidacją; `skip` → `skipped`; pozostałe: wszystkie błędy naraz, poprawne → draft; duplikat po (data, rodzaj, `categoryId` z `existing`, kwota, opis ?? ''); `newCategories` z draftów z `create`, w kolejności pierwszego wystąpienia. **Gotowe, gdy:** `transactions.test.ts` zielone, w tym test czystości (wejście zamrożone `Object.freeze`, dwa wywołania równe).
5. **Weryfikacja.** `npm run lint && npm run format:check && npm run typecheck && npm test && npm run build`. **Gotowe, gdy:** wszystkie kod 0, PR z raportem.

## Review Focus

- Numer wiersza = indeks w `sheet.rows` + 1. Dziś `parseCsv` usuwa puste wiersze ze środka, co przesuwa numery względem Excela; krok 0 to naprawia.
- Brak `Date.now()` i bibliotek w domenie.
