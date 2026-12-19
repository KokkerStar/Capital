# T02 — PWA + deploy na GitHub Pages

## Status

`done` · zmergowane na `main` 2026-12-19 (PR #5, merge `bc93120`) · deploy zielony, aplikacja pod https://kokkerstar.github.io/Capital/

## Cel

Aplikacja z `main` jest automatycznie publikowana pod `https://kokkerstar.github.io/Capital/`, da się ją zainstalować jako PWA i po pierwszej wizycie otwiera się bez sieci.

## Kontekst

- [`PLAN.md`](../../PLAN.md) — sekcja 2 (Stack: `vite-plugin-pwa`, GitHub Pages, base `/Capital/`), sekcja 8 (D5, D10).
- [`T01-scaffold.md`](T01-scaffold.md) — skrypty `package.json`, `ci.yml`, `base: '/Capital/'` w `vite.config.ts` są już na `main`.
- `vite-plugin-pwa` 2.0.0 ma w peer deps `vite ^8` i `@vite-pwa/assets-generator ^1 || ^2` (stan 2026-12-19).
- Aplikacja nie ma jeszcze routera ani danych; precache obejmuje tylko statyczny build.

## Kontrakty

**Konfiguracja PWA** w `pwa.config.ts` (osobny moduł, żeby test mógł ją zaimportować bez buildu):

```ts
import type { VitePWAOptions } from 'vite-plugin-pwa';
export const pwaOptions: Partial<VitePWAOptions>;
```

Wymagane wartości:

| Pole | Wartość |
| ---- | ------- |
| `registerType` | `'autoUpdate'` (D10) |
| `injectRegister` | `'auto'` — rejestracja SW bez zmian w `src/` |
| `pwaAssets` | `{ config: true }` — ikony generowane w buildzie z `pwa-assets.config.ts` |
| `manifest.name` / `short_name` | `'Capital'` |
| `manifest.description` | krótki opis po polsku (D7) |
| `manifest.lang` | `'pl'` |
| `manifest.start_url` / `scope` | `'/Capital/'` |
| `manifest.display` | `'standalone'` |
| `manifest.theme_color` / `background_color` | jeden kolor, ten sam co `<meta name="theme-color">` |
| `workbox.globPatterns` | obejmuje `**/*.{js,css,html,svg,png,ico,webmanifest}` |
| `workbox.navigateFallback` | `'/Capital/index.html'` |

**Ikony**: źródło `public/logo.svg` (własny prosty znak geometryczny, bez cudzych logo), preset `minimal2023Preset` z `@vite-pwa/assets-generator` w `pwa-assets.config.ts`. W repo nie ma plików PNG; generuje je build.

**Deploy**: `.github/workflows/deploy.yml`
- wyzwalacze: `push` na `main`, `workflow_dispatch`;
- `permissions`: `contents: read`, `pages: write`, `id-token: write`; `concurrency: { group: pages, cancel-in-progress: false }`;
- job `build`: checkout → setup-node z `.nvmrc` + cache npm → `npm ci` → `npm test` → `npm run build` → `actions/configure-pages` → `actions/upload-pages-artifact` (`path: dist`);
- job `deploy` (`needs: build`, `environment: github-pages`, `url` z wyjścia kroku): `actions/deploy-pages`.

`ci.yml` zostaje bez zmian.

## Pliki

Tworzone lub zmieniane (pełna lista; poza nią nic nie zmieniasz):

```
package.json, package-lock.json   (+ vite-plugin-pwa, @vite-pwa/assets-generator jako devDependencies)
pwa.config.ts                     (nowy: pwaOptions)
pwa-assets.config.ts              (nowy: preset ikon, źródło public/logo.svg)
public/logo.svg                   (nowy)
vite.config.ts                    (+ VitePWA(pwaOptions))
index.html                        (+ <meta name="theme-color">, <meta name="description">)
tsconfig.node.json                (include: pwa.config.ts, pwa-assets.config.ts)
eslint.config.js                  (te dwa pliki w bloku z globals.node)
tests/pwa/manifest.test.ts        (nowy)
.github/workflows/deploy.yml      (nowy)
README.md                         (sekcja „Wdrożenie”: adres, jak działa deploy, jednorazowe ustawienie Pages)
```

## Ograniczenia

- Bez zmian w `src/` (rejestracja SW przez `injectRegister: 'auto'`). UI aktualizacji/offline to T09.
- Bez `devOptions` (SW tylko w buildzie produkcyjnym; `npm run dev` bez SW).
- Bez runtime cachingu zewnętrznych zasobów i bez zewnętrznych hostów (fonty, CDN, analityka): brak żądań poza origin aplikacji.
- Wersje akcji GitHub: aktualne główne wersje oficjalnych `actions/*`; żadnych akcji spoza `actions/`.
- Testy w `node` (projekt `node` w Vitest łapie `tests/**`), bez jsdom i bez uruchamiania buildu w teście.
- Żadnych sekretów; Pages używa OIDC (`id-token: write`).

## Kryteria akceptacji

1. `npm ci && npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` kończy się kodem 0; `ci.yml` zielone na SHA z pakietu przekazania.
2. `tests/pwa/manifest.test.ts` sprawdza wartości z tabeli „Konfiguracja PWA” (w tym `start_url` i `scope` równe `base` z `vite.config.ts`, `display: 'standalone'`, `navigateFallback`) i jest zielony.
3. Po `npm run build` w `dist/` są: `manifest.webmanifest` z ikonami co najmniej 192×192, 512×512 i jedną `purpose: 'maskable'`; `sw.js`; `index.html` z linkiem do manifestu i skryptem rejestracji SW, wszystkie ścieżki z prefiksem `/Capital/`. Dowód: wklejony w raporcie wynik `ls dist` i `cat dist/manifest.webmanifest`.
4. `npm run preview` → w Chrome DevTools › Application: manifest bez błędów, SW `activated`; po włączeniu „Offline” i przeładowaniu strona pokazuje nagłówek „Capital”. Dowód: opis lub zrzut w raporcie.
5. `deploy.yml` przechodzi walidację (np. `actionlint`, jeśli dostępny, albo poprawne sparsowanie YAML) i ma kroki z sekcji „Deploy”.
6. Po merge'u i jednorazowym ustawieniu przez Człowieka *Settings › Pages › Source: GitHub Actions* workflow „Deploy” jest zielony, a `https://kokkerstar.github.io/Capital/` pokazuje aplikację (sprawdza Architekt przy ustawianiu `done`).

## Review Focus

- Czy `base`, `start_url`, `scope` i `navigateFallback` są spójne (`/Capital/`), bez ścieżek od `/`.
- Czy deploy nie publikuje niezbudowanego lub nieprzetestowanego kodu i czy uprawnienia są minimalne.
- Czy precache nie łapie niczego spoza `dist/` i czy nie ma żądań do zewnętrznych hostów.
