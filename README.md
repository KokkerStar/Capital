# Capital

Capital to aplikacja webowa PWA (local-first) do śledzenia alokacji kapitału i domowego budżetu. Wszystkie dane użytkownika zostają wyłącznie w jego przeglądarce (IndexedDB) — aplikacja nie wysyła ich na żaden serwer, dlatego warto regularnie pobierać kopię zapasową JSON.

## Funkcje (v0.1.0)

- **Klasy aktywów i pozycje:** 4 domyślne klasy na start (z pełną edycją), dodawanie własnych klas i pozycji, archiwizacja i przywracanie.
- **Wyceny z historią:** ręczne dodawanie, edycja i usuwanie wycen pozycji (w tym wartości ujemnych), z automatycznym wyborem najnowszej wyceny.
- **Pulpit kapitału:** kapitał netto, data ostatniej aktualizacji, wykres pierścieniowy i tabela udziałów % według klas lub pozycji oraz lista pozycji poza wykresem.
- **Kopia zapasowa i trwałość:** eksport i import pełnej kopii JSON z walidacją i podglądem oraz możliwość włączenia trwałego przechowywania w przeglądarce.
- **PWA offline:** instalacja na urządzeniu i pełne działanie bez dostępu do sieci.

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
