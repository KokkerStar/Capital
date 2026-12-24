import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IconButton } from './IconButton';

describe('IconButton', () => {
  afterEach(() => {
    cleanup();
  });

  it('exposes the full label, a short title and hides the icon from screen readers', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    const ref = createRef<HTMLButtonElement>();
    render(
      <IconButton
        ref={ref}
        icon="edit"
        label="Zmień nazwę: Wydatek A"
        title="Zmień nazwę"
        onClick={onClick}
      />,
    );

    const button = screen.getByRole('button', { name: 'Zmień nazwę: Wydatek A' });
    expect(button).toHaveAttribute('title', 'Zmień nazwę');
    expect(button).toHaveAttribute('type', 'button');
    expect(button.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(ref.current).toBe(button);
    await user.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('does not fire when disabled', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<IconButton icon="up" label="W górę: A" title="W górę" disabled onClick={onClick} />);
    await user.click(screen.getByRole('button', { name: 'W górę: A' }));
    expect(onClick).not.toHaveBeenCalled();
  });
});
