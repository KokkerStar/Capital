# T29 — Ustawienia budżetu: spójny formularz bez pustego paska

## Status

`proposed` · zlecone przez Człowieka 2026-12-24, czeka na akceptację. Nie wdrażać przed `approved`.

## Cel

„Budżet → Ustawienia” to jedna lekka karta z trzema grupami i jednakowymi polami. Pusty biały pasek znika. Zachowanie zapisu zostaje.

## Kontekst

- [`PLAN.md`](../../PLAN.md) §8: D17, D25–D27, **D32**. Komponent: `src/ui/BudgetSettingsForm.tsx`.
- Zrzut Człowieka nie dotarł. Objawy odtworzone na `50d1d39` (Chromium, 360 × 740 i 1280 × 800):

| Objaw | Przyczyna |
| ----- | --------- |
| Pusty biały pasek pod „Zapisz” (332 × 34 px na telefonie, 512 × 34 px na komputerze) | `<p role="status" className="status-message">` jest zawsze w DOM, a `.status-message` ma tło, ramkę i padding także bez tekstu |
| Pola „Rok startowy” i „Od dnia miesiąca” z systemową ramką `2px inset`, bez zaokrągleń, 24 px wysokości | style pól obejmują tylko `type='text'` i `type='date'`, a te pola mają `type='number'` |
| Checkbox, etykiety i pola stykają się | `.field` nie mają między sobą odstępu |
| „Zapisz” przylega do opcji „Stopa oszczędności” | brak odstępu grupy; `.form-actions` ma na telefonie zerowy padding |

Dolny margines `7rem + env(safe-area-inset-bottom)` już istnieje na `.app` (T24, T26). Zadanie go zachowuje i sprawdza, bez dodawania drugiego.

## Układ

1. **Karta** (maks. `32rem`, tło, promień i cień jak pozostałe karty) z trzema grupami rozdzielonymi cienką linią. Tytuły grup: „Rok startowy”, „Późne wpływy”, „Stopa oszczędności”. Napis „Ustawienia budżetu” zostaje tylko dla czytników.
2. **Pola liczbowe:** 44 px wysokości, `1px solid var(--border-strong)`, `--radius-sm`, tekst 16 px. Na telefonie pełna szerokość, powyżej 600 px maks. `10rem`. Styl obejmuje `.field input[type='number']`, więc fokus, błąd i motyw ciemny działają jak w innych polach.
3. **Checkbox i opcje radio:** wiersz min. 44 px, klikalny w całości, kontrolka 18 px, 12 px do etykiety, tekst jak treść, a nie jak podpis.
4. **Odstępy:** etykieta–pole 6 px, elementy grupy 12 px, padding grupy 18 px.
5. **Stopka pod kartą:** „Zapisz” (44 px), a obok komunikat „Zapisano ustawienia budżetu.” w kolorze `--success`. Pusty komunikat nie ma tła, ramki ani paddingu.
6. **Fokus:** pola jak dziś (`--focus-ring` + `--focus-glow`), checkbox i radio obwódka 2 px `--focus-ring`.

## Pliki

```
src/ui/BudgetSettingsForm.tsx
src/ui/texts.ts
src/ui/styles.css
src/ui/BudgetScreen.test.tsx
```

## Ograniczenia

- Bez zmian w `domain/`, `storage/`, `app/`. Etykiety pól i opcji bez zmian.
- `.radio-option`, `.form-fieldset` i `.form-actions` są używane też na innych ekranach: nowe reguły tylko pod `.budget-settings`. `.status-message` w stanach wczytywania i błędów bez zmian.
- Element `role="status"` zostaje w DOM przez cały czas, inaczej czytnik może pominąć komunikat.

## Przypadki brzegowe

| Przypadek | Oczekiwane |
| --------- | ---------- |
| Zmiana dowolnego pola po zapisie | komunikat znika, układ się nie przesuwa |
| Błąd zakresu | komunikat pod polem, czerwona ramka; dane bez zmian |
| Błędny dzień, potem wyłączenie przesuwania | pole wraca do ostatniego zapisanego dnia i traci błąd (dziś zablokowane pole uniemożliwia zapis) |
| Błąd zapisu | `role="alert"` pod stopką |
| 320 px, tekst 200% | etykiety się zawijają, 0 px poziomego scrolla |

## Kryteria akceptacji

1. `npm ci && npm run lint && npm run format:check && npm run typecheck && npm test && npm run build` → kod 0; CI zielone.
2. Testy w `BudgetScreen.test.tsx`:
   1. przed zapisem `role="status"` istnieje, jest pusty i nie ma klasy `status-message`; po zapisie zawiera „Zapisano ustawienia budżetu.”, a po zmianie pola znów jest pusty;
   2. grupy „Późne wpływy” i „Stopa oszczędności” są dostępne przez `getByRole('group', { name })`;
   3. dzień `99`, wyłączenie przesuwania i „Zapisz” → zapis się udaje, a dzień ma poprzednią wartość.
3. Playwright na `npm run preview`, 360 × 740, 320 × 640 i 1280 × 800, oba motywy:
   1. przed zapisem pod „Zapisz” nie ma elementu z tłem lub ramką;
   2. oba pola mają tę samą wysokość (44 px ± 1), ramkę 1 px solid, promień i rozmiar tekstu;
   3. wiersze checkboxa i radio mają ≥ 44 px, a odstęp między kartą a „Zapisz” wynosi ≥ 16 px;
   4. fokus klawiaturą jest widoczny na każdej kontrolce;
   5. dolny padding `.app` ≥ 112 px, `scrollWidth` strony ≤ szerokość okna, brak błędów konsoli.
4. Pulpit kapitału i formularz transakcji (wspólne `.radio-option`) wyglądają jak przed zmianą.
5. Zrzuty Ustawień 360 px w obu motywach w raporcie.
