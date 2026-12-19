# T01 — Szkielet projektu + CI: plan wdrożenia

> **Dla Budowniczego:** realizuj krok po kroku, odhaczając `- [ ]`. Jedno zadanie = jedna gałąź `t01-scaffold` od świeżego `main`. Na końcu PR z raportem i pakietem przekazania wg `AGENTS.md`.

**Cel:** pusty, kompletny projekt React + TS + Vite z warstwami `domain/ storage/ app/ ui/`, testami w dwóch środowiskach, lintem pilnującym granic warstw i CI na GitHub Actions.

**Architektura:** jeden pakiet npm (bez monorepo). TypeScript przez project references (`tsconfig.app.json` dla `src/`, `tsconfig.node.json` dla konfiguracji i `tests/`). Granice warstw przez wbudowaną regułę ESLint `no-restricted-imports` z osobnym blokiem konfiguracji per katalog. Vitest z dwoma projektami: `node` i `dom`.

**Stack:** Node 26 LTS, npm, TypeScript `~6.0`, Vite 8, React 19, Vitest 5, ESLint 10 (flat config) + `typescript-eslint`, Prettier 3, jsdom, Testing Library.

**Spec:** [`T01-scaffold.md`](T01-scaffold.md)

## Global Constraints

- Node 26 (`.nvmrc` = `26`, `"engines": { "node": ">=26" }`), npm, `package-lock.json` w repo.
- TypeScript `~6.0` (nie 7.x: `typescript-eslint` wymaga `<6.1.0`). PLAN.md D5.
- `strict: true`, `noUncheckedIndexedAccess: true` w obu tsconfigach.
- Bez aliasów ścieżek (`@/…`) w T01: importy względne. Reguła warstw ma łapać importy względne.
- Lint bez reguł typowanych (`tseslint.configs.recommended`, nie `recommendedTypeChecked`), żeby `ESLint#lintText` działał na plikach wirtualnych w teście granic.
- Vite `base: '/Capital/'`.
- Zakazane w T01: PWA, router, Recharts, `idb`, deploy Pages, logika domenowa, pliki `*.xlsx`/`*.csv`.

## Review Focus

1. Import względny `../storage/x` i `../../storage` z `src/ui/**` → musi być błąd lint (test w Task 3).
2. Import `react` lub `react-dom` z `src/domain/**` → błąd lint (Task 3).
3. Testy `src/domain/**` uruchamiane w środowisku `node`, nie `jsdom` (asercja `typeof window === 'undefined'` w Task 2).
4. `npm run typecheck` obejmuje `vite.config.ts`, `eslint.config.js` i `tests/**` (Task 1, `tsconfig.node.json`).
5. `dist/index.html` odwołuje się do zasobów pod `/Capital/` (Task 5).

---

### Task 1: Projekt Vite + TypeScript + React

**Files:**
- Create: `package.json`, `.nvmrc`, `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src/ui/App.tsx`, `src/domain/index.ts`, `src/storage/index.ts`, `src/app/index.ts`

**Interfaces:**
- Produces: `export function App(): JSX.Element` w `src/ui/App.tsx` (renderuje `<h1>Capital</h1>` i akapit „Wkrótce: podgląd kapitału.”); skrypty `dev`, `build`, `preview`, `typecheck`.

- [ ] **Step 1:** `npm create vite@latest` w katalogu tymczasowym (szablon `react-ts`) jako punkt odniesienia; przenieś tylko pliki z listy, układ katalogów jak w `AGENTS.md`. Dodaj `"type": "module"`, `"private": true`, `engines`.
- [ ] **Step 2:** Przypnij `typescript` do `~6.0`. `tsconfig.json` = tylko `references` do `app` i `node`, `files: []`. `tsconfig.app.json`: `include: ["src"]`, `jsx: "react-jsx"`, `noEmit: true`, `types: ["vite/client"]`. `tsconfig.node.json`: `include: ["vite.config.ts", "eslint.config.js", "tests"]`, `allowJs: true`, `checkJs: true`, `noEmit: true`, `types: ["node"]`.
- [ ] **Step 3:** Skrypty: `"build": "tsc -b && vite build"`, `"typecheck": "tsc -b"`, `"dev": "vite"`, `"preview": "vite preview"`.
- [ ] **Step 4:** Każdy z `src/domain|storage|app/index.ts` eksportuje `{}` (`export {};`) i ma jednolinijkowy komentarz o roli warstwy (treść z `AGENTS.md`).
- [ ] **Step 5:** Run: `npm run typecheck && npm run build` → kod 0, powstaje `dist/index.html`.
- [ ] **Step 6:** Commit `chore(t01): vite react ts skeleton`.

### Task 2: Vitest w dwóch środowiskach

**Files:**
- Modify: `package.json`, `vite.config.ts`
- Create: `src/test/setup.ts`, `src/ui/App.test.tsx`, `src/domain/smoke.test.ts`

**Interfaces:**
- Consumes: `App` z Task 1.
- Produces: skrypty `test` (`vitest run`), `test:watch` (`vitest`); projekty Vitest `node` i `dom`.

- [ ] **Step 1: Testy (najpierw czerwone)**

```ts
// src/domain/smoke.test.ts
import { describe, it, expect } from 'vitest';
describe('domain environment', () => {
  it('runs without DOM', () => {
    expect(typeof window).toBe('undefined');
  });
});
```

```tsx
// src/ui/App.test.tsx
import { render, screen } from '@testing-library/react';
import { App } from './App';
it('renders app title', () => {
  render(<App />);
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Capital');
});
```

- [ ] **Step 2:** Run: `npx vitest run` → FAIL (brak konfiguracji / zależności).
- [ ] **Step 3:** Zainstaluj `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/dom`, `@testing-library/jest-dom`. W `vite.config.ts` → `test.projects`:
  - `node`: `environment: 'node'`, `include: ['src/domain/**/*.test.ts', 'src/storage/**/*.test.ts', 'tests/**/*.test.ts']`
  - `dom`: `environment: 'jsdom'`, `include: ['src/ui/**/*.test.{ts,tsx}', 'src/app/**/*.test.{ts,tsx}']`, `setupFiles: ['src/test/setup.ts']`
  - `src/test/setup.ts`: `import '@testing-library/jest-dom/vitest';`
- [ ] **Step 4:** Run: `npm test` → 2 testy PASS, w wyjściu widać oba projekty (`node`, `dom`).
- [ ] **Step 5:** Commit `test(t01): vitest node + dom projects`.

### Task 3: ESLint z regułą granic warstw (TDD)

**Files:**
- Create: `eslint.config.js`, `tests/lint/boundaries.test.ts`
- Modify: `package.json`

**Interfaces:**
- Produces: skrypt `"lint": "eslint . --max-warnings 0"`; tabela zakazów ze specyfikacji (sekcja Kontrakty) jako bloki `files: [...]` + `no-restricted-imports`.

- [ ] **Step 1: Test (czerwony)** — `tests/lint/boundaries.test.ts` używa `new ESLint({ cwd: process.cwd() })` i `eslint.lintText(code, { filePath })`. Funkcja pomocnicza `ruleIds(code, filePath): Promise<string[]>`. Przypadki (`it.each`):

| filePath | code | oczekiwane |
| -------- | ---- | ---------- |
| `src/ui/Fake.tsx` | `import { x } from '../storage/repo';` | zawiera `no-restricted-imports` |
| `src/ui/deep/Fake.tsx` | `import { x } from '../../storage';` | zawiera `no-restricted-imports` |
| `src/ui/Fake.tsx` | `import { openDB } from 'idb';` | zawiera `no-restricted-imports` |
| `src/domain/fake.ts` | `import { useState } from 'react';` | zawiera `no-restricted-imports` |
| `src/domain/fake.ts` | `import { x } from '../app';` | zawiera `no-restricted-imports` |
| `src/storage/fake.ts` | `import { x } from '../ui/App';` | zawiera `no-restricted-imports` |
| `src/app/fake.ts` | `import { x } from '../ui/App';` | zawiera `no-restricted-imports` |
| `src/ui/Fake.tsx` | `import { x } from '../app';` | NIE zawiera |
| `src/app/fake.ts` | `import { x } from '../storage';` | NIE zawiera |
| `src/storage/fake.ts` | `import { x } from '../domain';` | NIE zawiera |

  Każdy `code` kończy się użyciem importu (`console.log(x)` itp.), żeby nie łapać innych reguł zamiast badanej; asercja patrzy tylko na obecność/brak `no-restricted-imports`.
- [ ] **Step 2:** Run: `npm test -- tests/lint` → FAIL.
- [ ] **Step 3:** Zainstaluj `eslint`, `@eslint/js`, `typescript-eslint`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`, `globals`. `eslint.config.js`: `ignores: ['dist', 'coverage']`, `js.configs.recommended`, `tseslint.configs.recommended`, react-hooks i react-refresh dla `src/ui/**`, a potem bloki warstw. Wzorce w `patterns.group` w stylu gitignore, np. dla `src/ui/**`: `['**/storage', '**/storage/**']` + `paths: ['idb']`; dla `src/domain/**`: `['**/storage', '**/storage/**', '**/app', '**/app/**', '**/ui', '**/ui/**']` + `paths: ['react', 'react-dom', 'idb']`. Każdy wzorzec z `message` wskazującym `AGENTS.md#architektura-i-granice-warstw`.
- [ ] **Step 4:** Run: `npm test -- tests/lint && npm run lint` → PASS, 0 ostrzeżeń.
- [ ] **Step 5:** Commit `chore(t01): eslint with layer boundaries`.

### Task 4: Prettier

**Files:**
- Create: `.prettierrc.json`, `.prettierignore`
- Modify: `package.json`

- [ ] **Step 1:** Zainstaluj `prettier`, `eslint-config-prettier` (dopnij na końcu `eslint.config.js` — to jedyna dozwolona zmiana tego pliku tutaj). `.prettierrc.json`: `{ "singleQuote": true, "printWidth": 100 }`. `.prettierignore`: `dist`, `coverage`, `package-lock.json`, `.claude`.
- [ ] **Step 2:** Skrypty `format` (`prettier . --write`), `format:check` (`prettier . --check`). Run `npm run format`, potem `npm run format:check` → PASS.
- [ ] **Step 3:** Commit `chore(t01): prettier`.

### Task 5: CI i README

**Files:**
- Create: `.github/workflows/ci.yml`, `README.md`

- [ ] **Step 1:** `ci.yml`: `on: { push: { branches: [main] }, pull_request: {} }`, `permissions: { contents: read }`, `concurrency` per ref z `cancel-in-progress: true`, jeden job `ci` na `ubuntu-latest`: `actions/checkout`, `actions/setup-node` (`node-version-file: .nvmrc`, `cache: npm`), `npm ci`, `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`, `npm run build`. Akcje w aktualnych głównych wersjach.
- [ ] **Step 2:** `README.md`: jedno zdanie o projekcie, „dane zostają w przeglądarce”, sekcja komend (6 skryptów), linki do `AGENTS.md` i `PLAN.md`. Bez danych osobowych.
- [ ] **Step 3:** Run lokalnie pełny zestaw: `npm ci && npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → kod 0. Sprawdź: `grep -q '/Capital/assets/' dist/index.html` → kod 0.
- [ ] **Step 4:** Commit `ci(t01): github actions workflow and readme`, push, otwórz PR `T01 — Szkielet projektu + CI` z raportem (Zrobione · Kryteria akceptacji 1–6 z dowodami · Odstępstwa · Pytania / ryzyka · Pakiet przekazania do Architekta).
- [ ] **Step 5:** CI w PR zielone na ostatnim SHA; SHA wpisany w pakiecie.
