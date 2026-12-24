// Motyw jasny/ciemny (T23, D26). Wybór to preferencja urządzenia, nie dane użytkownika:
// trzymamy go w localStorage, żeby skrypt w index.html ustawił motyw przed pierwszym malowaniem.
import { useCallback, useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'capital-theme';

/** Kolor paska przeglądarki (`<meta name="theme-color">`) = tło strony w danym motywie. */
export const THEME_COLORS: Readonly<Record<Theme, string>> = Object.freeze({
  light: '#f5f5f7',
  dark: '#0b1220',
});

function defaultStorage(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

export function readStoredTheme(storage: Storage | undefined = defaultStorage()): Theme | null {
  if (!storage) {
    return null;
  }
  try {
    const value = storage.getItem(THEME_STORAGE_KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

export function storeTheme(theme: Theme, storage: Storage | undefined = defaultStorage()): void {
  try {
    storage?.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Prywatny tryb albo brak miejsca: motyw działa do końca sesji.
  }
}

export function resolveInitialTheme(stored: Theme | null, prefersDark: boolean): Theme {
  return stored ?? (prefersDark ? 'dark' : 'light');
}

export function applyTheme(theme: Theme, doc: Document = document): void {
  doc.documentElement.dataset.theme = theme;
  doc.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme]);
}

function systemPrefersDark(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
}

function currentTheme(): Theme {
  const fromDom =
    typeof document === 'undefined' ? undefined : document.documentElement.dataset.theme;
  if (fromDom === 'light' || fromDom === 'dark') {
    return fromDom;
  }
  return resolveInitialTheme(readStoredTheme(), systemPrefersDark());
}

/** Bieżący motyw i jego zmiana; wybór zapisuje się na tym urządzeniu. */
export function useTheme(): [Theme, (theme: Theme) => void] {
  const [theme, setThemeState] = useState<Theme>(currentTheme);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const setTheme = useCallback((next: Theme) => {
    storeTheme(next);
    setThemeState(next);
  }, []);

  return [theme, setTheme];
}
