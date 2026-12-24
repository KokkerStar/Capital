# PLAN.md — Capital

Status: **zaakceptowany 2026-12-19** · Architekt: Claude · Człowiek: Dawid

## 1. Zakres

Capital to aplikacja webowa PWA, local-first, łącząca podgląd portfela (alokacja kapitału) z domowym budżetem (miesięczne przepływy). Dane w 100% w przeglądarce użytkownika (IndexedDB), kopia zapasowa jako plik JSON.

### Etap 1 — MVP: Kapitał
- Własne klasy aktywów (domyślnie: Akcje, Obligacje, Krypto, Gotówka) i pozycje w klasach, dodawane ręcznie.
- Ręczna wycena pozycji z datą; historia wycen (bieżąca wartość = ostatnia wycena).
- Pulpit: wykres pierścieniowy z udziałem %, łączna kwota kapitału, data ostatniej aktualizacji wyceny.
- Zapis w IndexedDB; eksport i import kopii zapasowej JSON.
- Poza zakresem: kursy z API, wiele walut z przeliczaniem, konta/logowanie, synchronizacja.

### Etap 2 — Budżet i przepływy
- Logika arkusza referencyjnego (sekcja 5) przeniesiona do czystej warstwy `src/domain/budget/`: kategorie przychodów, wydatków i oszczędności; plan miesięczny; rejestr transakcji; podsumowania miesięczne i roczne; stopa oszczędności; „do rozdysponowania”; budżet vs. wykonanie.
- Powiązanie kategorii oszczędności z klasą/pozycją kapitału (wpłaty na kapitał).

### Etap 3 — Most z Excela
- Jednorazowy importer XLSX/CSV: podgląd, mapowanie kolumn i kategorii, walidacja całości przed zapisem, zapis atomowy, automatyczna kopia zapasowa przed importem i możliwość wycofania całej paczki.

## 2. Stack

| Obszar | Wybór |
| ------ | ----- |
| UI | React + TypeScript (strict) |
| Build | Vite |
| Testy | Vitest (+ Testing Library dla UI, `fake-indexeddb` dla storage) |
| Lint | ESLint (flat config) + reguła granic warstw; Prettier |
| Dane | IndexedDB przez cienką bibliotekę `idb` |
| PWA | `vite-plugin-pwa` (manifest, service worker, offline) |
| Hosting | GitHub Pages (statyczny build, base `/Capital/`) |
| CI | GitHub Actions: lint, typecheck, test, build; deploy Pages z `main` |

Node, menedżer pakietów i TypeScript: D5. Pozostałe wersje: aktualne stabilne w momencie zadania, zamrożone w `package-lock.json`.

## 3. Architektura

Warstwy i reguły importów: patrz [`AGENTS.md`](AGENTS.md#architektura-i-granice-warstw). Skrót: `ui → app → (domain, storage)`, `storage → domain`, `domain` nie zależy od niczego.

```
src/domain/capital/   Etap 1: klasy, pozycje, wyceny, agregacje
src/domain/budget/    Etap 2: kategorie, plan, transakcje, podsumowania
src/domain/import/    Etap 3: mapowanie i walidacja wierszy
src/domain/shared/    Money, daty/miesiące, identyfikatory, Result
src/storage/          schemat IndexedDB, migracje, repozytoria, backup
src/app/              use-cases + hooki React
src/ui/               ekrany i komponenty
```

## 4. Model danych

Zasady wspólne:
- `id`: UUID (`crypto.randomUUID()`); `createdAt`/`updatedAt`: ISO datetime.
- Kwoty: `amountMinor: number` (liczba całkowita, grosze) + `currency` (kod ISO 4217). W MVP każda kwota jest w walucie bazowej; pole `currency` istnieje od początku, żeby multi-waluta nie wymagała migracji danych.
- Data: `YYYY-MM-DD`; miesiąc: `YYYY-MM`.
- Usuwanie elementów z historią = `archived: true` (miękkie), żeby nie gubić wycen i transakcji.
- Każdy rekord ma opcjonalne `importBatchId` (Etap 3: wycofanie paczki importu).
- Wersja schematu w IndexedDB i w pliku backupu (`schemaVersion`); każda zmiana = migracja z testem.

### Etap 1 (schemat v1)

| Store | Pola | Uwagi |
| ----- | ---- | ----- |
| `settings` | `id='app'`, `baseCurrency`, `locale`, `schemaVersion` | singleton |
| `assetClasses` | `id`, `name`, `color`, `order`, `archived` | domyślne 4 klasy tworzone przy pierwszym uruchomieniu |
| `holdings` | `id`, `assetClassId`, `name`, `currency`, `note?`, `order`, `archived` | pozycja w klasie |
| `valuations` | `id`, `holdingId`, `date`, `amountMinor`, `currency` | indeks `[holdingId, date]`; bieżąca wartość = najnowsza data |

Obliczenia domenowe Etapu 1: suma kapitału, udział % klasy i pozycji (suma udziałów = 100% po zaokrągleniu metodą największych reszt), data ostatniej wyceny (max po bieżących wycenach), wartości ujemne i zerowe (patrz przypadki brzegowe).

### Etap 2 (schemat v2, dodawane store'y)

| Store | Pola | Odpowiednik w arkuszu |
| ----- | ---- | --------------------- |
| `settings` (+pola) | `budgetStartYear`, `lateIncomeShift: {enabled, fromDay}`, `savingsRateMode: 'allocated' \| 'notSpent'` | zakładka Settings |
| `budgetCategories` | `id`, `kind: 'income' \| 'expense' \| 'savings'`, `name`, `order`, `archived`, `linkedAssetClassId?`, `linkedHoldingId?` | tabele Income / Expenses / Savings |
| `budgetPlanEntries` | `id`, `categoryId`, `month`, `amountMinor` | siatka Budget Planning (kategoria × miesiąc) |
| `transactions` | `id`, `date`, `kind`, `categoryId`, `amountMinor` (dodatnia), `details?` | tabela Tracking |

Wartości pochodne (nie zapisywane, liczone w `domain/`): data efektywna, saldo narastające, sumy, stopy, rankingi.

### Etap 3 (schemat v3)

| Store | Pola |
| ----- | ---- |
| `importBatches` | `id`, `source` (`xlsx`/`csv`), `fileName`, `importedAt`, `counts`, `backupRef` |

## 5. Arkusz referencyjny `Budget Plan.xlsx` (Etap 2 i 3)

Plik jest tylko referencją struktury; nie trafia do repo. Nazwy kategorii z arkusza traktujemy jako dane użytkownika: nie kodujemy ich w aplikacji ani w testach.

| Zakładka | Zawartość | Mapowanie |
| -------- | --------- | --------- |
| **Settings** | rok startowy; „Shift late income” (aktywne, od dnia X miesiąca); tryb stopy oszczędności | `settings` (Etap 2) |
| **Budget Planning** | 3 sekcje (Income, Expenses, Savings), wiersz = kategoria, kolumny = 12 miesięcy + Total, bloki dla 12 kolejnych lat od roku startowego; suma sekcji per miesiąc; wiersz „To be allocated” | `budgetCategories` + `budgetPlanEntries` |
| **Budget Tracking** | tabela: Date, Type (Income/Expenses/Savings), Category, Amount, Details, Balance, Effective Date | `transactions`; Balance i Effective Date liczone |
| **Calculations** (ukryta) | wybrany rok/okres, dni w okresie i upłynięte, saldo okresu, stopa oszczędności, top 5 kategorii + „Other” per typ, tracked vs budget per miesiąc | funkcje `domain/budget/` |
| **Budget Dashboard** | wybór roku i okresu (miesiąc / cały rok), tabela kategorii: Tracked, Budget, %Compl., Remaining, Excess; wykresy | ekran pulpitu budżetu |
| **Dropdown Data** (ukryta) | listy lat i miesięcy do selektorów | tylko UI |

Reguły do przeniesienia do `domain/budget/` (każda z testami):

1. **Suma wiersza planu**: `total(kategoria, rok) = Σ miesięcy`.
2. **Suma sekcji**: `Σ kategorii` danego typu w miesiącu i w roku.
3. **Do rozdysponowania**: `income − (expenses + savings)` per miesiąc i rok (plan).
4. **Data efektywna transakcji**: jeśli `kind = income` i `lateIncomeShift.enabled` i `dzień(date) ≥ fromDay` → 1. dzień następnego miesiąca (z przejściem roku), w innym przypadku `date`. Agregacje okresów używają daty efektywnej.
5. **Saldo narastające**: `Σ income − Σ (expenses + savings)` dla transakcji z `date ≤` bieżąca (po dacie, nie efektywnej).
6. **Wykonanie vs budżet** (per kategoria i okres): `tracked`, `budget`, `%compl = tracked / budget` (brak, gdy budget = 0), `remaining = max(budget − tracked, 0)`, `excess = max(tracked − budget, 0)`.
7. **Saldo okresu**: `income − (expenses + savings)` z transakcji w okresie.
8. **Stopa oszczędności**: tryb `allocated` = `savings / income`; tryb `notSpent` = `(income − expenses) / income`; brak, gdy income = 0.
9. **Okres**: miesiąc albo cały rok; dni w okresie i dni upłynięte względem przekazanej daty „dziś” (przeszłe okresy = pełne, przyszłe = 0).
10. **Struktura do wykresów**: top 5 kategorii per typ wg kwoty + „Pozostałe” (reszta do sumy), pomijając zera; sortowanie kategorii wg wykonania, potem budżetu.
11. **Powiązanie z kapitałem** (nowe, poza arkuszem): transakcja oszczędności w kategorii powiązanej z klasą/pozycją to wpłata na kapitał; pulpit kapitału może pokazać wpłaty vs wycenę. Szczegóły decyduje T16.

Różnice celowe względem arkusza: brak limitu 12 lat i stałej liczby wierszy; kategorie bez limitu; rok startowy tylko jako domyślny początek widoku.

## 6. Przypadki brzegowe

- Portfel pusty / wszystkie wartości 0 → pulpit ze stanem pustym, bez dzielenia przez zero.
- Wycena ujemna (np. dług) → dozwolona w danych, wykres pokazuje tylko dodatnie składniki z adnotacją; suma netto liczy wszystko (D6).
- Pozycja bez wyceny → nie wchodzi do sumy, oznaczona w UI.
- Zaokrąglenia udziałów % → suma zawsze 100,0%.
- Import backupu z nowszym `schemaVersion` → odmowa z komunikatem; ze starszym → migracja w pamięci, potem zapis.
- Błąd w trakcie importu → transakcja IndexedDB wycofana, dane bez zmian.
- Data efektywna w grudniu → styczeń kolejnego roku.
- Brak wsparcia IndexedDB / tryb prywatny z limitem → komunikat i prośba o eksport.
- Utrata danych przez wyczyszczenie przeglądarki → przypomnienie o kopii, `navigator.storage.persist()`.

## 7. Zadania

Każde zadanie: osobna specyfikacja `docs/tasks/TNN-slug.md`, osobny PR, zielone CI.

### Etap 1 — Kapitał ✅ (T01–T09 done 2026-12-23, wydanie `v0.1.0`)

| ID | Zadanie | Wynik sprawdzalny |
| -- | ------- | ----------------- |
| T01 | Szkielet projektu + CI | `npm run lint/typecheck/test/build` zielone lokalnie i w Actions; reguła warstw blokuje `ui → storage` |
| T02 | PWA + deploy na GitHub Pages | aplikacja pod `https://kokkerstar.github.io/Capital/`, instalowalna, działa offline |
| T03 | Domena: `Money`, daty, klasy/pozycje/wyceny, agregacje | testy domeny: suma, udziały (100%), ostatnia wycena, przypadki brzegowe |
| T04 | Storage v1: schemat, repozytoria, migracje, seed domyślnych klas | testy na `fake-indexeddb`: CRUD, seed raz, migracja |
| T05 | UI: zarządzanie klasami i pozycjami | dodaj/edytuj/archiwizuj klasę i pozycję; testy komponentów |
| T06 | UI: wprowadzanie wyceny + historia pozycji | nowa wycena zmienia sumę i datę ostatniej aktualizacji |
| T07 | UI: pulpit kapitału (wykres pierścieniowy, suma, data, legenda %) | wykres zgodny z agregacją z T03; przełącznik klasy/pozycje (wg D2) |
| T08 | Kopia zapasowa: eksport/import JSON | round-trip eksport→import daje identyczne dane; błędny plik nie zmienia bazy |
| T09 | Domknięcie MVP: stany puste, błędy, a11y, `storage.persist`, wydanie `v0.1.0` | checklista MVP odhaczona, tag `v0.1.0` |

### Etap 2 — Budżet ✅ (T10–T17 done)

| ID | Zadanie | Wynik sprawdzalny |
| -- | ------- | ----------------- |
| T10 | Domena budżetu: typy, data efektywna, saldo narastające (reguły 4–5) | testy reguł 4–5 |
| T11 | Domena budżetu: plan, sumy, do rozdysponowania, wykonanie vs budżet, stopa oszczędności, okresy, top 5 (reguły 1–3, 6–10) | testy reguł z wartościami policzonymi ręcznie |
| T12 | Storage v2: migracja v1→v2, repozytoria budżetu, backup v2 | migracja zachowuje dane v1; backup v1 importuje się do v2 |
| T13 | UI: ustawienia budżetu i kategorie | CRUD kategorii trzech typów, ustawienia z sekcji 5 |
| T14 | UI: plan budżetu (siatka kategoria × miesiąc dla roku) | edycja komórki aktualizuje sumy wiersza, sekcji i „do rozdysponowania” |
| T15 | UI: rejestr transakcji | dodawanie/edycja/filtr; saldo i data efektywna widoczne |
| T16 | Powiązanie oszczędności z kapitałem | wpłaty widoczne przy klasie/pozycji; decyzja modelu w „Decyzjach” |
| T17 | UI: pulpit budżetu (rok/okres, KPI, tabela wykonania, wykresy) | wartości zgodne z T11 dla danych testowych |

### Etap 3 — Most z Excela ✅ (T18–T21 done 2026-12-24)

| ID | Zadanie | Wynik sprawdzalny |
| -- | ------- | ----------------- |
| T18 | Parser XLSX/CSV do surowych wierszy (w Web Workerze, bez zapisu) | testy na syntetycznych plikach o strukturze z sekcji 5 |
| T19 | Domena importu: mapowanie kolumn i kategorii, walidacja, raport dry-run | każdy błędny wiersz ma komunikat; zero zapisów |
| T20 | Zapis importu: schemat v3 (`importBatches`), kopia v3, zapis atomowy z `importBatchId`, cofnięcie paczki (storage + app) | błąd w połowie = baza bez zmian; „cofnij import” usuwa tylko tę paczkę |
| T21 | UI kreatora importu: plik → arkusz → kolumny → kategorie → raport → kopia → zapis; lista paczek z „Cofnij import” | pełny przepływ na syntetycznym pliku w 360 i 1280 px |

### Ergonomia (po Etapie 3)

| ID | Zadanie | Wynik sprawdzalny |
| -- | ------- | ----------------- |
| T24 | Ergonomia mobilna: nawigacja i zakładki w jednym wierszu, tabele z przyklejoną kolumną, ikonki akcji | pomiary ze specyfikacji przy 360 i 320 px; 0 px poziomego scrolla strony |
| T25 | Usuwanie kategorii, pozycji i klas bez historii, z potwierdzeniem w miejscu | element z historią nie da się usunąć; baza spójna po usunięciu |
| T26 | Plan: widok miesiąca i całego roku, Podgląd / Edycja; komplet zakładek Budżetu widoczny na 360 px | start na bieżącym miesiącu; 0 uciętych kwot i zakładek przy 360 px |
| T27 | Import planu rocznego z arkusza Excela | plik w układzie „Budget Planning” → kategorie i kwoty w Planie; zapis atomowy |
| T28 | Wklejanie planu z dowolnej tabeli | nazwy i kwoty skopiowane z dowolnego arkusza → Plan; podgląd z miesiącami przed zapisem |
| T29 | Ustawienia budżetu: jedna karta, spójne pola, bez pustego paska komunikatu | pola tej samej wysokości i ramki; przed zapisem brak pustego kontenera |
| T30 | Pulpit budżetu: karta kapitału z wykresem alokacji, podsumowanie z saldem, tabele w trzech kolumnach | alokacja zgodna z głównym Pulpitem; 0 px przewijania tabel przy 360 px |
| T31 | Budżet nie cofa się przed rok startowy (Pulpit, Plan, Transakcje) | strzałka wstecz nieaktywna na granicy; wcześniejsze dane zapisane i widoczne po zmniejszeniu roku |
| T32 | Rozwijane listy w wyglądzie aplikacji, kopia zapasowa pod kołem zębatym w nagłówku | listy spójne w obu motywach; nawigacja ma trzy pozycje |
| T33 | Propozycja planu na kolejny rok z planu bieżącego i zmiany w procentach | podgląd zgodny z planem po zapisie; kwoty już wpisane w nowym roku zostają |
| T34 | Pulpit budżetu: słupki wykonania i planu w miesiącach oraz pierścienie kategorii (wykresy z arkusza) | sumy wykresów = tabele; na telefonie jeden pierścień naraz, 0 px przewijania strony |
| T35 | Te same wykresy budżetu na głównym Pulpicie, pod kapitałem | liczby zgodne z „Budżet → Pulpit → Cały rok” |
| T36 | Pierścienie kategorii pokazują podział planu, dopóki w okresie nie ma transakcji | podpis „Plan”; po pierwszej transakcji wykonanie |
| T37 | Główny Pulpit: wykres kapitału netto w czasie z historii wycen | ostatni punkt = kapitał netto; 0 px przewijania strony przy 360 px |
| T38 | Propozycja planu na kolejny rok także z wykonania; niezakończone i puste miesiące z planu | podgląd wymienia, skąd są miesiące; suma zgodna z planem po zapisie |
| T39 | Nieobowiązkowe pole „Wartość” w formularzu „Dodaj pozycję” | pozycja i pierwsza wycena zapisane razem albo wcale; puste pole działa jak dotąd |

## 8. Decyzje

Format: `D<n> · data · decyzja · uzasadnienie · status`. Status `zatwierdzona` tylko po słowach Człowieka.

| ID | Decyzja | Status |
| -- | ------- | ------ |
| D0 | Cykl Architekt (Claude) + Budowniczy (Antigravity) + Człowiek wg `duet-workflow`; skille w `.claude/skills/` | zatwierdzona (polecenie startowe, 2026-12-19) |
| D0a | Stack z sekcji 2; dane wyłącznie lokalnie; hosting GitHub Pages | zatwierdzona (polecenie startowe, 2026-12-19) |
| D0b | Kwoty w groszach (int), pole `currency` od v1, miękkie usuwanie, `importBatchId` od v1 | zatwierdzona (2026-12-19) |
| D1 | Waluta bazowa: **PLN**; pole `currency` w modelu od v1, bez przeliczania walut w Etapie 1 | zatwierdzona (2026-12-19) |
| D2 | Wykres: domyślnie **po klasach**, przełącznik na widok po pozycjach | zatwierdzona (2026-12-19) |
| D3 | **Historia wycen** (store `valuations`); bieżąca wartość = najnowsza wycena | zatwierdzona (2026-12-19) |
| D4 | Biblioteka wykresów: **Recharts** (React 19 w peer deps) | zatwierdzona (2026-12-19) |
| D5 | **Node 26 LTS** (`.nvmrc`: `26`), **npm**; TypeScript **6.0.x**, bo `typescript-eslint` nie wspiera jeszcze TS 7 (peer `<6.1.0`, stan 2026-12-19) | zatwierdzona (2026-12-19) |
| D6 | Wyceny ujemne dozwolone: wchodzą do sumy netto, wykres pokazuje tylko składniki dodatnie z adnotacją | zatwierdzona (2026-12-19) |
| D7 | Język UI: **polski**, bez i18n na start (teksty w jednym module, żeby i18n dało się dodać później) | zatwierdzona (2026-12-19) |
| D8 | Biblioteka do XLSX w Etapie 3 (T18): **`read-excel-file`** (MIT, utrzymywana, odczyt `.xlsx` w przeglądarce, wariant do własnego Web Workera). Odrzucone: `xlsx` (SheetJS) z npm — ostatnia wersja w rejestrze ma znane podatności, a nowsze wydania są tylko na własnym CDN; ExcelJS — duża i bez wydań od 2024. CSV parsujemy sami (bez biblioteki). Biblioteka ładowana tylko w Workerze importu | zatwierdzona (2026-12-24) |
| D9 | Domyślne 4 klasy: można zmieniać nazwę, kolor i kolejność oraz archiwizować; nie są specjalne w modelu | zatwierdzona (2026-12-19) |
| D10 | Aktualizacja PWA: `registerType: 'autoUpdate'` (nowa wersja aktywuje się sama po przeładowaniu); do ponownej oceny w T09, gdy pojawią się formularze z niezapisanymi danymi | zatwierdzona (2026-12-19) |
| D11 | Podstawa udziałów na wykresie = **suma dodatnich pozycji** (aktywa brutto). Udział klasy = suma udziałów jej dodatnich pozycji, więc widok klas i widok pozycji zawsze się zgadzają i sumują do 100,00%. Wartość netto klasy (z ujemnymi) jest pokazywana w legendzie, a pozycje ujemne w osobnej liście „Poza wykresem” | zatwierdzona (2026-12-19) |
| D12 | Kopia zapasowa (T08): plik JSON `capital-backup-YYYY-MM-DD.json` z polem `format: 'capital-backup'` i `schemaVersion`; zawiera wszystkie store'y (także rekordy zarchiwizowane). Import = **pełne zastąpienie** danych w jednej transakcji po podglądzie i potwierdzeniu; scalanie danych poza zakresem MVP. Plik walidowany w całości przed zapisem | zatwierdzona (2026-12-19) |
| D13 | Ponowna ocena D10 w T09: **zostaje `autoUpdate`**. Formularze są krótkie (nazwa, kwota, data), a nowa wersja aktywuje się dopiero przy przeładowaniu, więc ryzyko utraty wpisanych danych jest pomijalne. Wracamy do tematu przy budżecie (T14, siatka planu) | zatwierdzona (2026-12-20) |
| D14 | Rekordy budżetu (`budgetCategories`, `budgetPlanEntries`, `transactions`) mają te same metadane co Etap 1 (`id`, `createdAt`, `updatedAt`, `importBatchId?`) oraz `currency` przy kwotach (D0b, D1). Saldo narastające liczone w kolejności `date`, potem `createdAt`, potem `id` (deterministycznie przy wielu transakcjach jednego dnia). `fromDay` przesunięcia późnych wpływów: 1–31; dzień większy niż długość miesiąca oznacza brak przesunięcia w tym miesiącu | zatwierdzona (2026-12-23) |
| D15 | Obliczenia budżetu (T11): agregacje okresów po **dacie efektywnej**; procenty (wykonanie, stopa oszczędności) w punktach bazowych, zaokrąglane do najbliższego punktu, połówki od zera; brak wartości (`null`), gdy mianownik = 0; stopa może być ujemna lub > 100%. Zarchiwizowane kategorie biorą udział w obliczeniach tylko, gdy mają plan albo wykonanie w okresie | zatwierdzona (2026-12-23) |
| D16 | Storage v2 (T12): ustawienia budżetu jako **opcjonalne** pole `settings.budget` (brak = wartości domyślne liczone w `app/` z dzisiejszej daty), więc migracja v1→v2 tylko tworzy nowe store'y i podnosi `settings.schemaVersion`. Wpis planu jest unikalny dla pary (kategoria, miesiąc); kwota 0 usuwa wpis. Bez domyślnych kategorii budżetu (nazwy z arkusza są prywatne). Transakcje i wpisy planu usuwane trwale, kategorie archiwizowane. Backup v2 zawiera budżet; plik v1 wczytuje się z pustym budżetem | zatwierdzona (2026-12-23) |
| D17 | UI budżetu (T13): jedna pozycja nawigacji **„Budżet”** z wewnętrznymi zakładkami (T13: „Kategorie”, „Ustawienia”; T14 dołoży „Plan”, T15 „Transakcje”). Rodzaj kategorii (`kind`) jest **niezmienny** po utworzeniu, bo transakcje niosą `kind` (D14). Nazwa unikalna w obrębie rodzaju wśród niearchiwalnych (bez rozróżniania wielkości liter, po `trim`). Kolejność w rodzaju zmieniana przyciskami w górę/w dół. `settings.budget` zapisywane dopiero przy pierwszym „Zapisz” w ustawieniach | zatwierdzona (2026-12-24) |
| D18 | Plan budżetu (T14): zakładka „Plan” w „Budżecie” (kolejność: Kategorie, Plan, Ustawienia). Siatka na jeden rok, wybór roku strzałkami; domyślnie rok z dzisiejszej daty. Komórka zapisuje się przy opuszczeniu pola albo Enter; puste pole lub 0 usuwa wpis (D16); Escape przywraca wartość. Zarchiwizowane kategorie z wpisami w danym roku są widoczne tylko do odczytu (D15). Na wąskim ekranie tabela przewija się poziomo w swoim kontenerze, a kolumna nazw zostaje przyklejona. D13 potwierdzona: `autoUpdate` zostaje, bo każda komórka zapisuje się od razu | zatwierdzona (2026-12-24) |
| D19 | Rejestr transakcji (T15): zakładka „Transakcje” (kolejność: Kategorie, Plan, Transakcje, Ustawienia). Widok jednego miesiąca **po dacie transakcji**, wybór miesiąca strzałkami, domyślnie bieżący. Saldo narastające liczone z **wszystkich** transakcji do końca miesiąca (D14), a podsumowanie miesiąca (wpływy, wydatki, oszczędności, saldo okresu) **po dacie efektywnej** (D15), więc wpływ z 28. dnia jest na liście w swoim miesiącu, ale liczy się do następnego; lista pokazuje wtedy datę efektywną. Daty z przyszłości dozwolone (planowane wpisy). Nowa transakcja tylko w aktywnej kategorii; przy edycji można zostawić obecną kategorię, nawet zarchiwizowaną. Usunięcie trwałe z potwierdzeniem (D16) | zatwierdzona (2026-12-24) |
| D20 | Powiązanie oszczędności z kapitałem (T16): kategoria **oszczędności** może być powiązana z **jedną klasą albo jedną pozycją** kapitału (najwyżej jedno z pól `linkedAssetClassId` / `linkedHoldingId`); inne rodzaje nie mają powiązań. Nowe powiązanie tylko z aktywnym celem; obecny cel zostaje, gdy zostanie zarchiwizowany. Wpłata na kapitał = transakcja oszczędności w powiązanej kategorii z datą ≤ dziś (bez planowanych z przyszłości). Wpłaty na pozycję liczą się też do jej bieżącej klasy; wpłaty na klasę tylko do klasy. Wpłaty są widoczne przy klasach i pozycjach na ekranie „Klasy i pozycje”; nie zmieniają wycen ani udziałów portfela. Bez zmian schematu i formatu kopii (pola są w modelu od T12) | zatwierdzona (2026-12-24) |
| D21 | Pulpit budżetu (T17): zakładka **„Pulpit”** jako pierwsza i domyślna w „Budżecie” (kolejność: Pulpit, Kategorie, Plan, Transakcje, Ustawienia). Okres = rok (strzałki) + „Cały rok” albo miesiąc (domyślnie bieżący miesiąc z dzisiejszej daty; rok startowy z ustawień nie ogranicza wyboru). Kafelki: wykonanie i plan per rodzaj, saldo okresu, stopa oszczędności (tryb z ustawień), dni upłynięte z dni okresu. Tabele wykonania per rodzaj sortowane wg wykonania, potem planu (reguła 10). Wykresy: donut top 5 + „Pozostałe” per rodzaj z wykonania, ze stałą paletą 5 kolorów + szary dla „Pozostałych”; legenda tekstowa niesie dane. Wszystkie liczby z funkcji T11 (D15) | zatwierdzona (2026-12-24) |
| D22 | Import transakcji (T19, T20): importujemy tabelę transakcji (odpowiednik **Budget Tracking**); siatka planu i ustawienia poza zakresem Etapu 3 (osobne zadanie, jeśli będzie potrzebne). Kolumny mapowane automatycznie po nagłówkach pl/en z możliwością ręcznej zmiany. Kategorie z pliku (rodzaj + nazwa bez wielkości liter) dopasowane do aktywnych kategorii, inaczej tworzone; użytkownik może zmienić dopasowanie albo pominąć kategorię. Kwoty muszą być dodatnie, waluta = PLN. Wiersze błędne są wyliczone z numerem wiersza i powodem; zapisać można tylko wiersze poprawne, po potwierdzeniu liczby pominiętych. Duplikaty istniejących transakcji (data, rodzaj, kategoria, kwota, opis) to ostrzeżenie, nie błąd | zatwierdzona (2026-12-24) |
| D23 | Zapis i cofanie importu (T20, T21): import podzielony na T20 (storage + app) i T21 (kreator UI). Paczka = rekord `importBatches` (`source`, `fileName`, `importedAt`, `counts`, `backupRef`); każda zapisana transakcja i nowa kategoria ma `importBatchId`. Przed zapisem kreator **automatycznie pobiera kopię zapasową JSON** (istniejący eksport), a jej nazwa trafia do `backupRef`. Zapis w jednej transakcji IndexedDB, po ponownej walidacji. Cofnięcie usuwa transakcje paczki, jej kategorie bez innych odwołań (transakcji spoza paczki, wpisów planu) i rekord paczki; transakcje paczki zmienione ręcznie też są usuwane. Schemat i kopia v3 (`importBatches`); kopie v1–v2 wczytują się z pustą listą paczek | zatwierdzona (2026-12-24) |
| D24 | Kreator importu (T21): zakładka **„Import”** w „Budżecie” (między Transakcje a Ustawienia) z kreatorem i listą paczek. Opcja **„Zamień kwoty ujemne na dodatnie”** (domyślnie wyłączona) dla arkuszy, w których wydatki mają znak minus; zero zawsze jest błędem. Duplikaty domyślnie pomijane. Cofnięcie paczki wymaga potwierdzenia w miejscu, z ostrzeżeniem, że usuwa też transakcje zmienione ręcznie | zatwierdzona (2026-12-24) |
| D25 | Wygląd w stylu Apple (T22, tylko `styles.css`): paleta neutralna `#f5f5f7`/`#1d1d1f`, font systemowy z trackingiem zależnym od rozmiaru, karty bez ramek z miękkim cieniem, przyciski-pigułki ze skalowaniem 0,97 przy naciśnięciu, przyklejona półprzezroczysta nawigacja główna, zakładki Budżetu jako przełącznik segmentowy, kafelki KPI; obsługa `prefers-reduced-motion`, `prefers-reduced-transparency`, `prefers-contrast: more`. Bez trybu ciemnego (osobna decyzja). | zatwierdzona (2026-12-24) |
| D26 | Motyw ciemny (T23): przełącznik jasny/ciemny w nagłówku; bez zapisanego wyboru motyw z `prefers-color-scheme`. Wybór w `localStorage` (`capital-theme`): to ustawienie urządzenia, nie dane, więc nie trafia do IndexedDB ani do kopii JSON; skrypt inline w `index.html` ustawia `data-theme` przed malowaniem. Tokeny kolorów w `:root`, wartości ciemne pod `:root[data-theme='dark']`; wykresy budżetu przez `var(--chart-N)` z ciemnymi stopniami palety. Nagłówek jako jeden pasek: logo, nazwa, nawigacja, przełącznik. | zatwierdzona (2026-12-24) |
| D27 | Ergonomia mobilna (T24), do 600 px: nawigacja główna w jednym wierszu ze skrótami etykiet, przyklejona bez wiersza z logo; zakładki Budżetu w jednym przewijanym wierszu (zastępuje kryterium T22); plan jako jedna tabela z grupami zamiast czterech (zmienia układ z D18, zapis komórek bez zmian); podsumowania jako karta z wierszami; akcje w listach jako własne ikonki SVG z `aria-label` i `title`, na każdej szerokości | zatwierdzona (2026-12-24) |
| D28 | Usuwanie (T25): kategorię, pozycję i klasę można usunąć na stałe tylko bez historii (transakcji, wycen, pozycji w klasie, powiązań); wpisy planu kategorii usuwane razem z nią; element z historią można tylko zarchiwizować. Zawsze potwierdzenie w miejscu, bez „Cofnij”. Uzupełnia D0b i D16; schemat bez zmian | zatwierdzona (2026-12-24) |
| D29 | Plan (T26): domyślnie jeden, bieżący miesiąc w podglądzie, obok przełączniki „Miesiąc / Cały rok” i „Podgląd / Edycja”; widok roku i zapis komórek z D18 zostają. Do 600 px: zakładka „Ustawienia” jako ikonka z pełną nazwą dostępną, dzięki czemu wszystkie zakładki mieszczą się bez przewijania (zmienia D27); tabele przewijane zatrzymują się na krawędzi kolumny | zlecona wprost przez Człowieka (2026-12-24) |
| D30 | Import planu (T27): układ rozpoznawany automatycznie (wiersz z rodzajem i miesiącami, pod nim kategorie, na końcu suma), po jednym roku naraz. Brakujące kategorie są tworzone, kwoty > 0 z pliku nadpisują plan, puste komórki i zera niczego nie zmieniają. Przed zapisem pobierana jest kopia JSON; bez „Cofnij import”, bo nadpisanych kwot nie dałoby się przywrócić bez zmiany schematu i formatu kopii (inaczej niż D23) | import zlecony przez Człowieka (2026-12-24), szczegóły do potwierdzenia w PR |
| D31 | Plan ze schowka (T28): zamiast obsługi kolejnych układów plików aplikacja przyjmuje tabelę skopiowaną z dowolnego arkusza. Grupę i miesiące odczytuje, gdy są w tabeli, a o brakujące pyta. Separator przed dokładnie trzema cyframi oddziela tysiące (kwoty mają najwyżej 2 miejsca po przecinku). Zapis według zasad D30 | wariant wybrany przez Człowieka (2026-12-24), szczegóły do potwierdzenia w PR |
| D32 | Pulpit i ustawienia budżetu (T29, T30): wykresy tylko dla **kapitału**. W „Budżet → Pulpit” karta alokacji według klas z ostatnich wycen, niezależna od okresu; pierścienie „Największe kategorie” usunięte (zmienia D21), transakcje bez wykresów. Saldo okresu jako liczba główna zamiast sześciu kafelków. Tabele wykonania: Kategoria, Wykonanie, „Do planu” (`plan − wykonanie`), czerwony tylko dla przekroczonych wydatków. Ustawienia jako jedna karta z trzema grupami. Bez zmian domeny, schematu i kopii | zatwierdzona (2026-12-24) |
| D33 | Rok startowy ogranicza nawigację (T31): Pulpit, Plan i Transakcje zaczynają się od stycznia `budgetStartYear`; późniejszy niż bieżący otwiera się na swoim styczniu. Wcześniejsze dane zostają w bazie, kopii i saldzie narastającym. Formularz transakcji odrzuca daty sprzed roku startowego. Gdy ustawień nie zapisano, granicą jest rok najstarszych danych (najpóźniej bieżący), żeby nowy rok kalendarzowy niczego nie ukrył. Bez zmian schematu i kopii | zlecona wprost przez Człowieka (2026-12-24) |
| D34 | Listy i nagłówek (T32): zostaje natywny `<select>`, a wygląd rozwinięcia nadaje CSS (`appearance: base-select`), bez biblioteki i własnej obsługi klawiatury. Przeglądarka bez wsparcia pokazuje listę systemową. „Kopia zapasowa” znika z głównej nawigacji i otwiera się kołem zębatym w nagłówku; suwaki nadal oznaczają ustawienia budżetu | zlecona wprost przez Człowieka (2026-12-24), szczegóły do potwierdzenia w PR |
| D35 | Propozycja planu (T33): podstawą jest **plan** poprzedniego roku, a przelicznikiem procent na grupę (Wpływy, Wydatki, Oszczędności) z możliwą korektą dla kategorii. Każdy miesiąc przeliczany osobno, do grosza. Kwoty już wpisane w nowym roku zostają, chyba że użytkownik zaznaczy zastąpienie (wtedy kopia JSON przed zapisem). Procenty nie są zapamiętywane; bez zmian schematu i kopii | zatwierdzona (2026-12-24) |
| D36 | Wykresy budżetu na pulpicie (T34), zmienia D32: pod kartą kapitału wracają cztery wykresy z arkusza. Słupki pokazują zawsze cały wybrany rok, z wykonaniem na tle planu; pierścienie (5 kategorii i „Pozostałe”) wybrany okres. Na telefonie jeden pierścień naraz, z przełącznikiem. Kolory rodzajów z arkusza: zielony, różowy, niebieski. „Transakcje” nadal bez wykresów. Bez zmian schematu i kopii | zlecona wprost przez Człowieka (2026-12-24), szczegóły do potwierdzenia w PR |
| D37 | Główny Pulpit (T35) pokazuje pod kapitałem te same wykresy budżetu co „Budżet → Pulpit” (D36), zawsze dla całego bieżącego roku i bez wyboru okresu; w „Budżecie” wykresy zostają. Bez danych budżetu nic się nie pokazuje. Bez zmian schematu i kopii | zlecona wprost przez Człowieka (2026-12-24), okres do potwierdzenia w PR |
| D38 | Pierścienie kategorii (T36): gdy w okresie nie ma żadnego wykonania, wszystkie trzy pokazują podział **planu**, z podpisem „Plan”. Pierwsza transakcja w okresie przełącza całą kartę na wykonanie; plan i wykonanie nigdy nie są w jednej karcie razem. Uzupełnia D36 i D37 | zatwierdzona (2026-12-24) |
| D39 | Kapitał w czasie (T37), uzupełnia D32: wykres liniowy na głównym Pulpicie, pod alokacją. Jeden punkt na każdy dzień z wyceną; pozycja liczy się od pierwszej wyceny i między wycenami zachowuje ostatnią wartość. Zakres pozycji jak w kapitale netto (bez zarchiwizowanych), więc ostatni punkt zawsze się z nim zgadza. Cała historia, bez wyboru zakresu; wpłat i zysków wykres nie rozróżnia. Bez zmian schematu i kopii | zlecona wprost przez Człowieka (2026-12-24), szczegóły do potwierdzenia w PR |
| D40 | Propozycja planu z wykonania (T38), rozszerza D35: podstawą może być plan albo **wykonanie** oglądanego roku. Miesiąc zakończony i z transakcjami liczy się w całości z wykonania (z przesunięciem późnych wpływów, jak na Pulpicie), każdy inny z planu, a bez planu zostaje pusty. Bez średnich i ekstrapolacji, bo gubią sezonowość. Domyślnie nadal plan; procenty i zapis bez zmian. Bez zmian schematu i kopii | zlecona przez Człowieka (2026-12-24), zasada dla niepełnego roku do potwierdzenia w PR |
| D41 | Pierwsza wartość przy dodawaniu pozycji (T39): nieobowiązkowe pole „Wartość” zapisuje zwykłą wycenę z **dzisiejszą datą**, w jednej transakcji z pozycją. Zero i kwoty ujemne dozwolone jak w wycenach (D6). Edycja pozycji nie ma tego pola; kolejne kwoty i inne daty w „Wyceny”. Bez zmian schematu i kopii. Numery D39 i D40 zostają dla T37 i T38 | zlecona przez Człowieka (2026-12-24), data do potwierdzenia w PR |
