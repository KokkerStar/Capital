# Capital

Capital to aplikacja webowa PWA (local-first) do śledzenia alokacji kapitału i domowego budżetu. Wszystkie dane użytkownika zostają wyłącznie w jego przeglądarce.

## Komendy

Wymagany Node.js 26 LTS (`.nvmrc`) oraz `npm`.

- `npm run dev` — serwer deweloperski Vite
- `npm run lint` — sprawdzenie ESLint (w tym granic warstw, `--max-warnings 0`)
- `npm run format:check` — sprawdzenie formatowania Prettier (`npm run format` zapisuje zmiany)
- `npm run typecheck` — kontrola typów TypeScript (`tsc -b`)
- `npm test` — testy Vitest (`node` dla `domain/` i `storage/`, `jsdom` dla `ui/` i `app/`)
- `npm run build` — budowa wersji produkcyjnej do `dist/`

## Wdrożenie

Aplikacja jest publikowana na GitHub Pages pod adresem: <https://kokkerstar.github.io/Capital/>.

- **Automatyczny deploy:** workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) uruchamia się przy każdym pushu na `main` (oraz ręcznie przez `workflow_dispatch`), wykonuje `npm ci`, `npm test` i `npm run build`, a następnie publikuje katalog `dist/`.
- **Jednorazowa konfiguracja:** w ustawieniach repozytorium wybierz _Settings › Pages › Build and deployment › Source: GitHub Actions_.

## Dokumentacja

- [AGENTS.md](AGENTS.md) — zasady współpracy, architektura i granice warstw
- [PLAN.md](PLAN.md) — zakres etapów, stack, model danych i decyzje
