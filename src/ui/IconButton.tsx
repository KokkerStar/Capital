import type { ComponentPropsWithRef, JSX } from 'react';
import { Icon, type IconName } from './icons';

export interface IconButtonProps extends Omit<
  ComponentPropsWithRef<'button'>,
  'children' | 'title' | 'type' | 'className' | 'aria-label'
> {
  icon: IconName;
  /** Pełna nazwa dostępna, np. „Zmień nazwę: Wydatek A”. */
  label: string;
  /** Krótka etykieta akcji w dymku, np. „Zmień nazwę”. */
  title: string;
  danger?: boolean;
}

export function IconButton({
  icon,
  label,
  title,
  danger = false,
  ...rest
}: IconButtonProps): JSX.Element {
  return (
    <button
      {...rest}
      type="button"
      className={`btn btn-ghost btn-icon${danger ? ' btn-danger' : ''}`}
      aria-label={label}
      title={title}
    >
      <Icon name={icon} />
    </button>
  );
}
