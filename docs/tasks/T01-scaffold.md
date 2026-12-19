# T01 — Szkielet projektu + CI

## Status

`proposed` · Architekt: Claude · 2026-12-19
Po akceptacji Człowieka: plan krok po kroku w `T01-scaffold.plan.md` (skill `writing-plans`), status → `approved`.

## Cel

Pusty, ale kompletny projekt React + TypeScript + Vite z warstwami `domain/ storage/ app/ ui/`, testami, lintem z regułą granic warstw i CI na GitHub Actions, tak żeby każde kolejne zadanie zaczynało od zielonego `main`.

## Kontekst

- [`PLAN.md`](../../PLAN.md) — sekcje 2 (Stack), 3 (Architektura), 8 (Decyzje D5).
- [`AGENTS.md`](../../AGENTS.md) — „Architektura i granice warstw”, „Środowisko Budowniczego”.
- Repo zawiera tylko dokumenty i `.claude/skills/`; to pierwszy kod.

## Kontrakty

Skrypty w `package.json` (nazwy są kontraktem dla CI i kolejnych zadań):

| Skrypt | Działanie |
| ------ | --------- |
| `dev` | serwer deweloperski Vite |
| `build` | `tsc -b` + `vite build` do `dist/` |
| `preview` | podgląd buildu |
| `lint` | ESLint na całym repo, `--max-warnings 0` |
| `format` / `format:check` | Prettier zapis / sprawdzenie |
| `typecheck` | `tsc -b --noEmit` (lub odpowiednik dla project references) |
| `test` | `vitest run` |
| `test:watch` | `vitest` |

Reguła warstw (ESLint, `no-restricted-imports` z wzorcami ścieżek lub `eslint-plugin-boundaries`):

| Plik w | Może importować | Nie może |
| ------ | --------------- | -------- |
| `src/domain/**` | `src/domain/**` | `react`, `idb`, `src/storage`, `src/app`, `src/ui` |
| `src/storage/**` | `src/domain/**`, `idb` | `react`, `src/app`, `src/ui` |
| `src/app/**` | `src/domain/**`, `src/storage/**`, `react` | `src/ui` |
| `src/ui/**` | `src/app/**`, `src/domain/**`, `react` | `src/storage/**`, `idb` |

## Pliki

Tworzone (pełna lista; poza nią nic nie zmieniasz, z wyjątkiem `PLAN.md` sekcja 8, wiersz D5):

```
package.json, package-lock.json
.nvmrc
tsconfig.json, tsconfig.app.json, tsconfig.node.json
vite.config.ts            (base: '/Capital/', konfiguracja Vitest w tym pliku lub w vitest.config.ts)
eslint.config.js
.prettierrc.json, .prettierignore
index.html
src/main.tsx
src/ui/App.tsx            (nagłówek „Capital” i tekst zastępczy)
src/ui/App.test.tsx       (render: widać „Capital”)
src/domain/index.ts       (pusty eksport + komentarz o roli warstwy)
src/domain/smoke.test.ts  (test działający bez DOM)
src/storage/index.ts
src/app/index.ts
src/test/setup.ts         (Testing Library / jest-dom)
tests/lint/boundaries.test.ts  (lub inny mechanizm z kryterium 4)
.github/workflows/ci.yml
README.md                 (krótko: czym jest projekt, komendy, link do AGENTS.md i PLAN.md)
```

## Ograniczenia

- Aktualne stabilne wersje bibliotek na dzień realizacji; Node w aktywnej wersji LTS zapisany w `.nvmrc` i w `engines`. Wybrane wersje Node i menedżera pakietów wpisz do `PLAN.md` D5 jako „proponowana”.
- Menedżer pakietów: `npm` (chyba że D5 zatwierdzi inaczej przed startem).
- TypeScript `strict: true`, `noUncheckedIndexedAccess: true`.
- Środowisko testów: `jsdom` tylko dla `src/ui/**` i `src/app/**`; `src/domain/**` i `src/storage/**` w `node`.
- Bez PWA, routera, biblioteki wykresów, `idb` i deployu Pages (to T02 i dalej). Bez logiki domenowej.
- Bez zewnętrznych usług w CI poza GitHub Actions; workflow uruchamiany na `push` do `main` i na `pull_request`.
- Żadnych plików `*.xlsx`/`*.csv`.

## Kryteria akceptacji

1. `npm ci && npm run lint && npm run typecheck && npm test && npm run build` kończy się kodem 0 na czystym klonie.
2. `npm run format:check` przechodzi.
3. `npm test` uruchamia co najmniej `App.test.tsx` (jsdom) i `smoke.test.ts` (node); oba zielone.
4. Import `src/storage` z pliku w `src/ui` (oraz `react` z `src/domain`) powoduje błąd `npm run lint`. Dowód: test w `tests/lint/` uruchamiający ESLint API na fikstur-stringach, albo w raporcie PR wynik ręcznego sprawdzenia z wklejonym błędem; preferowany test.
5. Workflow `ci.yml` na PR wykonuje kroki: checkout, setup-node z `.nvmrc` i cache npm, `npm ci`, `lint`, `format:check`, `typecheck`, `test`, `build`; status zielony na SHA z pakietu przekazania.
6. `npm run build` tworzy `dist/index.html` z zasobami pod ścieżką `/Capital/`.

## Review Focus

- Czy reguła warstw rzeczywiście łapie importy względne (`../storage`) i aliasy, a nie tylko jeden wariant ścieżki.
- Czy testy domeny nie ładują jsdom (szybkość, czystość warstwy).
- Czy `typecheck` obejmuje także pliki konfiguracyjne i testy.
