# T16 — Plan wdrożenia: powiązanie oszczędności z kapitałem

> Dla Budowniczego. Kontrakty, tabela testów i kryteria są w [`T16-savings-capital-link.md`](T16-savings-capital-link.md). Plan ustala tylko kolejność i warunki ukończenia. Każdy krok idzie tak: czerwony test → kod → zielone testy. Jeden commit na krok (`feat(t16): …`).

**Gałąź:** `t16-savings-capital-link` od świeżego `main`.

## Kroki

### 1. Domena: `contributions.ts`

- `CapitalLink`, `categoryLink`, `capitalContributions`; eksport w `src/domain/index.ts`.
- Mapa `holdingId → assetClassId` z `holdings`; zbiory istniejących id klas i pozycji; jedna pętla po transakcjach.
- Kwoty zbierane w tablicach na cel i sumowane `sumMinor`.
- **Gotowe, gdy:** testy `contributions.test.ts` są zielone.

### 2. App: `setBudgetCategoryLink`

- Kolejność sprawdzeń: istnienie kategorii (`NotFoundError`), potem rodzaj (`kindMismatch`), potem cel.
- Cel sprawdzany przez `getAssetClass` / `getHolding`; dozwolony, gdy aktywny albo równy `categoryLink(existing)`.
- Rekord budowany od nowa bez obu pól `linked*`, a potem z jednym albo żadnym.
- Opakowanie z `bump()` w `CapitalProvider`.
- **Gotowe, gdy:** testy `capitalService.test.ts` i `CapitalProvider.test.tsx` są zielone.

### 3. Dane widoku: `capitalLinkData.ts`

- `linkOptions`, `linkToValue`, `valueToLink`, `linkLabel`.
- Pozycje sortowane po kolejności klasy, potem `order`.
- **Gotowe, gdy:** testy `capitalLinkData.test.ts` są zielone.

### 4. UI: powiązanie w „Kategoriach”

- W sekcji „Oszczędności” wiersz pokazuje tekst powiązania, przycisk „Powiąż” i edytor z `select` + `optgroup`.
- Dane: `useAssetClasses({ includeArchived: true })`, `useHoldings({ includeArchived: true })`.
- **Gotowe, gdy:** testy `BudgetScreen.test.tsx` są zielone.

### 5. UI: wpłaty w „Klasach i pozycjach”

- `ClassesScreen` liczy `capitalContributions` raz i przekazuje kwoty do `AssetClassItem` i `HoldingItem` (props `contributionMinor?: number`).
- Tekst pokazuje się tylko przy kwocie > 0.
- **Gotowe, gdy:** `npm test` jest zielone w całości.

### 6. Weryfikacja

- `npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → kod 0.
- Kryterium 3: scenariusz na `npm run preview` w szerokości 360 px i na desktopie, zrzut 360 px do raportu.
- **Gotowe, gdy:** PR z raportem i pakietem przekazania ma zielone CI.

## Review Focus

Tak jak w specyfikacji: reguły liczenia wpłat, niezmiennik jednego pola powiązania, granice warstw, 360 px.
