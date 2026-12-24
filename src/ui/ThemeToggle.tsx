import type { JSX } from 'react';
import { useTheme, type Theme } from '../app';
import { texts } from './texts';

function SunIcon(): JSX.Element {
  return (
    <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" focusable="false">
      <circle cx="10" cy="10" r="3.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M10 1.75v2M10 16.25v2M1.75 10h2M16.25 10h2M4.17 4.17l1.41 1.41M14.42 14.42l1.41 1.41M4.17 15.83l1.41-1.41M14.42 5.58l1.41-1.41"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function MoonIcon(): JSX.Element {
  return (
    <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" focusable="false">
      <path
        d="M16.5 12.3A6.75 6.75 0 0 1 7.7 3.5a6.75 6.75 0 1 0 8.8 8.8Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const OPTIONS: readonly { theme: Theme; label: string; Icon: () => JSX.Element }[] = [
  { theme: 'light', label: texts.themeLight, Icon: SunIcon },
  { theme: 'dark', label: texts.themeDark, Icon: MoonIcon },
];

export function ThemeToggle(): JSX.Element {
  const [theme, setTheme] = useTheme();
  return (
    <div className="theme-toggle" role="group" aria-label={texts.themeLabel}>
      {OPTIONS.map(({ theme: option, label, Icon }) => (
        <button
          key={option}
          type="button"
          className={`theme-toggle-btn${theme === option ? ' theme-toggle-btn-active' : ''}`}
          aria-pressed={theme === option}
          aria-label={label}
          title={label}
          onClick={() => setTheme(option)}
        >
          <Icon />
        </button>
      ))}
    </div>
  );
}
