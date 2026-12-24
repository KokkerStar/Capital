# T18 — Plan wdrożenia: parser importu XLSX/CSV

> Dla Budowniczego. Kontrakty, tabela testów i kryteria są w [`T18-import-parser.md`](T18-import-parser.md). Plan ustala tylko kolejność i warunki ukończenia. Każdy krok idzie tak: czerwony test → kod → zielone testy. Jeden commit na krok (`feat(t18): …`).

## Kroki

### 1. Domena: typy, `trimRows`, `importSourceOf`

- `src/domain/import/types.ts` i `rows.ts`; eksport w `src/domain/index.ts`.
- **Gotowe, gdy:** testy `rows.test.ts` są zielone.

### 2. Domena: `parseCsv`

- Automat stanów po znakach (pole, cudzysłów, separator, koniec linii); wykrycie separatora z pierwszego wiersza poza cudzysłowem (więcej `;` niż `,` → `;`).
- **Gotowe, gdy:** testy `csv.test.ts` są zielone.

### 3. Zależności i budowa fixtures

- `npm install read-excel-file` oraz `npm install -D fflate`; `npm audit --omit=dev` bez high/critical.
- `src/app/import/test-xlsx.ts`: minimalny OOXML (`[Content_Types].xml`, `workbook.xml`, relacje, arkusze z `inlineStr`, liczbami i datami jako numerami seryjnymi ze stylem daty) spakowany `zipSync`.
- Sprawdź, który punkt wejścia biblioteki działa w Vitest i w Workerze (preferowany `read-excel-file/web-worker`); zapisz wybór w raporcie.
- **Gotowe, gdy:** prosty test czyta zbudowany plik i widzi nazwy arkuszy.

### 4. App: `parseWorkbookBytes`

- Kolejność sprawdzeń z kontraktu; XLSX przez bibliotekę, CSV przez `TextDecoder` (UTF-8 `fatal`, potem `windows-1250`) i `parseCsv`; `trimRows` na każdym arkuszu.
- **Gotowe, gdy:** testy `parseWorkbook.test.ts` są zielone.

### 5. App: Worker i `parseImportFile`

- `importWorker.ts` odbiera `{ bytes, fileName }`, odsyła wynik i kończy pracę; `parseImportFile` tworzy Worker przez `new Worker(new URL('./importWorker.ts', import.meta.url), { type: 'module' })` i zamyka go po odpowiedzi lub błędzie.
- Eksport w `src/app/index.ts`.
- **Gotowe, gdy:** `npm run build` tworzy osobny plik Workera, a główny chunk nie zawiera kodu biblioteki.

### 6. Weryfikacja

- `npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → kod 0; `npm audit --omit=dev`.
- Ręcznie: w `npm run preview` wywołaj `parseImportFile` z konsoli na syntetycznym pliku zbudowanym przez `test-xlsx.ts` (Playwright) i sprawdź wynik.
- **Gotowe, gdy:** PR z raportem i pakietem przekazania ma zielone CI.
