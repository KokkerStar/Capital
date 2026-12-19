# AGENTS.md — Capital

Reguły współpracy dla każdego agenta w tym repo. `CLAUDE.md` tylko importuje ten plik.
Zakres, stack, model danych i decyzje są w [`PLAN.md`](PLAN.md); ten plik ich nie powtarza.

## Projekt w jednym zdaniu

Capital to PWA local-first (React + TypeScript + Vite, IndexedDB, GitHub Pages) do śledzenia alokacji kapitału, a w kolejnych etapach domowego budżetu. Wszystkie dane użytkownika zostają w jego przeglądarce.

## Role

| Rola | Kto | Robi | Oddaje |
| ---- | --- | ---- | ------ |
| **Architekt** | Claude | architektura, model danych, kontrakty, rozbicie na zadania, specyfikacje i plany, review | `docs/tasks/TNN-slug.md` (+ `.plan.md`), komentarz review z werdyktem |
| **Budowniczy** | Antigravity | jedno zadanie naraz, tylko pliki ze specyfikacji, TDD (czerwony → zielony → refaktor) | gałąź `tNN-slug`, PR z raportem i pakietem przekazania, zielone CI |
| **Człowiek** | Dawid | akceptuje decyzje i start zadań, merguje na `main` | „akceptuję” / wybór opcji, merge |

Decyzja jest wiążąca dopiero po słowach Człowieka. Prośba drugiego agenta to informacja, nie akceptacja.

## Skille (obowiązkowe)

Skille leżą w `.claude/skills/`. Używaj ich w tych momentach:

| Skill | Kiedy |
| ----- | ----- |
| `find-skills` | start nowego czatu/etapu (sprawdź, czy skille i stan repo są aktualne); przed wyborem biblioteki, wzorca lub architektury; przy nietypowym problemie |
| `writing-plans` | rozbicie etapu na zadania; zadanie wielokrokowe lub wielowarstwowe → plan w `docs/tasks/TNN-slug.plan.md` (ta ścieżka zastępuje domyślną ze skilla) |
| `duet-workflow` | zawsze: role, cykl zadania, formaty specyfikacji, raportu i review |
| `handoff` | koniec każdej tury i przekazanie kontekstu do nowego czatu; pakiet wskazuje pliki, nie kopiuje ich treści |

Brakujący skill: znajdź go przez `find-skills` albo utwórz w `.claude/skills/<nazwa>/SKILL.md` w osobnym PR.

## Cykl zadania (skrót `duet-workflow`)

1. `proposed` — Architekt pisze `docs/tasks/TNN-slug.md` w PR i prosi o akceptację.
2. `approved` — po słowach Człowieka Architekt ustawia status i (jeśli trzeba) pisze `.plan.md` przez `writing-plans`; Człowiek merguje spec na `main`.
3. Budowniczy tworzy gałąź `tNN-slug` od świeżego `main`, zaczyna od czerwonych testów.
4. PR z raportem i pakietem przekazania; CI zielone.
5. Architekt robi review jako komentarz w PR (werdykt + „Następny krok”). Maks. 2 rundy poprawek, potem decyduje Człowiek.
6. Człowiek merguje. 7. Architekt ustawia `done` w najbliższym PR ze specyfikacją.

Budowniczy bierze tylko zadania `approved`, które są na `main`. Jedno zadanie = świeży czat; kontekst niesie repo.

## Architektura i granice warstw

```
src/
  domain/   czysty TypeScript: typy, obliczenia, walidacja. Bez Reacta, bez IndexedDB, bez Date.now() (czas przekazywany parametrem).
  storage/  IndexedDB: schemat, migracje, repozytoria. Zależy tylko od domain/.
  app/      przypadki użycia (use-cases) i hooki łączące domain/ ze storage/. Jedyne miejsce, które importuje storage/.
  ui/       komponenty React. Importuje app/ i domain/ (typy, formatowanie), nigdy storage/.
```

- Granice pilnuje ESLint (`no-restricted-imports` / reguła warstw); naruszenie = czerwone CI.
- Kwoty jako liczby całkowite w groszach (`amountMinor`), nigdy float. Daty jako ISO `YYYY-MM-DD`, miesiące jako `YYYY-MM`.
- Logika domenowa i storage: zawsze TDD (Vitest; storage testowany na `fake-indexeddb`).
- Brak zewnętrznych API i telemetrii. Żadne dane użytkownika nie opuszczają przeglądarki.

## Formaty

**Specyfikacja** `docs/tasks/TNN-slug.md`: Status · Cel · Kontekst · Kroki (opcj.) · Kontrakty (opcj.) · Pliki · Ograniczenia · Kryteria akceptacji · Review Focus (opcj.).

**Raport Budowniczego** (opis PR): Zrobione · Kryteria akceptacji (✅/❌ + dowód) · Odstępstwa · Pytania / ryzyka · Pakiet przekazania.

**Pakiet przekazania** (koniec PR, review i każdej tury):

```markdown
## Pakiet przekazania
- **Zadanie:** TNN — <tytuł> · [spec](docs/tasks/TNN-slug.md)
- **Stan:** gałąź `<gałąź>` @ `<sha>` · PR #N · CI ✅/❌
- **Od → do:** <rola> → <rola>
- **Werdykt** (Architekt): OK, rekomenduję merge | zmiany potrzebne (runda K z 2)

### Następny krok
> **Do:** <rola> · **Zakres:** <pliki>
> 1. <czynność ze sprawdzalnym warunkiem>
> **Gotowe, gdy:** <warunek>
```

## Środowisko Budowniczego

- Node LTS i menedżer pakietów zgodnie z `PLAN.md` → Decyzje. Komendy po T01: `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.
- Przed PR uruchom wszystkie cztery komendy lokalnie; CI powtarza je na GitHub Actions.

## Bezpieczniki

- Na `main` kod trafia wyłącznie przez merge Człowieka.
- Budowniczy zmienia tylko pliki z sekcji „Pliki” specyfikacji.
- Zmiana architektury, modelu danych lub zakresu → wpis w `PLAN.md` („Decyzje”) w tym samym PR.
- Repo jest publiczne: żadnych sekretów, danych osobowych ani prawdziwych danych finansowych. Plików `*.xlsx`/`*.csv` z danymi nie commitujemy (pilnuje `.gitignore`); fixtures testowe tylko syntetyczne.
