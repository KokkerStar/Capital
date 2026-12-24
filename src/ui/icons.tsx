import type { JSX } from 'react';

export type IconName = 'edit' | 'up' | 'down' | 'archive' | 'delete' | 'settings' | 'gear';

const PATHS: Record<IconName, string> = {
  edit: 'M12.5 4.5l3 3M3.75 16.25l.75-3.5 8.6-8.6a1.4 1.4 0 0 1 2 0l.75.75a1.4 1.4 0 0 1 0 2l-8.6 8.6-3.5.75Z',
  up: 'M10 16V4.5M5 9.5l5-5 5 5',
  down: 'M10 4v11.5M5 10.5l5 5 5-5',
  archive: 'M2.75 4h14.5v3.5H2.75ZM4 7.5V16h12V7.5M8 10.75h4',
  delete:
    'M3.5 5.5h13M7.5 5.5V3.25h5V5.5M5 5.5l.75 11.25h8.5L15 5.5M8.25 8.75v4.75M11.75 8.75v4.75',
  settings:
    'M3 6h8M15 6h2M13 4a2 2 0 1 0 0 4 2 2 0 1 0 0-4ZM3 14h2M9 14h8M7 12a2 2 0 1 0 0 4 2 2 0 1 0 0-4Z',
  gear: 'M8.43 4.31L8.66 2.21L11.34 2.21L11.57 4.31L12.91 4.87L14.56 3.55L16.45 5.44L15.13 7.09L15.69 8.43L17.79 8.66L17.79 11.34L15.69 11.57L15.13 12.91L16.45 14.56L14.56 16.45L12.91 15.13L11.57 15.69L11.34 17.79L8.66 17.79L8.43 15.69L7.09 15.13L5.44 16.45L3.55 14.56L4.87 12.91L4.31 11.57L2.21 11.34L2.21 8.66L4.31 8.43L4.87 7.09L3.55 5.44L5.44 3.55L7.09 4.87ZM10 7.4a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 1 0 0-5.2Z',
};

/** Własne ikony akcji (T24, D27); nazwę dostępną niesie przycisk. */
export function Icon({ name }: { name: IconName }): JSX.Element {
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false">
      <path
        d={PATHS[name]}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
