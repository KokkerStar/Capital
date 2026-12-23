# Changelog

Wszystkie istotne zmiany w projekcie Capital są dokumentowane w tym pliku.

## 0.1.0 — 2026-12-23

Pierwsze wydanie MVP (Etap 1 — Kapitał):

- **Klasy aktywów i pozycje:** 4 domyślne klasy na start (Akcje, Obligacje, Krypto, Gotówka), dodawanie, edycja nazwy/koloru/notatki oraz miękka archiwizacja i przywracanie.
- **Wyceny z historią:** ręczne dodawanie, edycja i usuwanie wycen pozycji z datą (w tym wartości ujemnych); bieżąca wartość pozycji to najnowsza wycena.
- **Pulpit kapitału:** kapitał netto, data ostatniej wyceny, wykres pierścieniowy alokacji (leniwie ładowany) z przełącznikiem „Według klas / Według pozycji”, tabela udziałów sumujących się do 100,00% oraz sekcja „Poza wykresem” dla wartości ujemnych i pozycji bez wyceny.
- **Kopia zapasowa i trwałość danych:** eksport i import pełnej kopii zapasowej w formacie JSON z walidacją przed zapisem i podglądem zmian; opcjonalna prośba o trwałe przechowywanie danych w przeglądarce (`navigator.storage.persist()`).
- **PWA offline:** instalowalna aplikacja webowa z obsługą offline i wykrywaniem nowszej wersji bazy otwartej w innej karcie.
