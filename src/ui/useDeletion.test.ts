import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useDeletion, type DeletionTarget } from './useDeletion';

function makeTarget(overrides: Partial<DeletionTarget> = {}): DeletionTarget {
  return {
    key: 'category:a',
    check: async () => ({ blocked: false, text: 'Usunąć?' }),
    remove: async () => 'deleted',
    ...overrides,
  };
}

describe('useDeletion', () => {
  const onRemoved = vi.fn();

  afterEach(() => {
    onRemoved.mockClear();
    document.body.replaceChildren();
  });

  function setup() {
    const button = document.createElement('button');
    document.body.append(button);
    return { button, hook: renderHook(() => useDeletion()).result };
  }

  it('switches to the blocked panel when the item gained history meanwhile', async () => {
    const { button, hook } = setup();
    const target = makeTarget({ remove: async () => ({ blocked: true, text: 'Ma 1 transakcję' }) });
    await act(() => hook.current.start(target, button));
    await act(() => hook.current.confirm(target, onRemoved));
    expect(hook.current.openKey).toBe('category:a');
    expect(hook.current.panel).toEqual({ blocked: true, text: 'Ma 1 transakcję' });
    expect(onRemoved).not.toHaveBeenCalled();
  });

  it('removes once for a double confirmation', async () => {
    const { button, hook } = setup();
    const remove = vi.fn(async () => 'deleted' as const);
    const target = makeTarget({ remove });
    await act(() => hook.current.start(target, button));
    await act(async () => {
      await Promise.all([
        hook.current.confirm(target, onRemoved),
        hook.current.confirm(target, onRemoved),
      ]);
    });
    expect(remove).toHaveBeenCalledTimes(1);
    expect(onRemoved).toHaveBeenCalledTimes(1);
    expect(hook.current.openKey).toBeNull();
  });

  it.each([
    ['notFound', async () => 'notFound' as const],
    [
      'a failure',
      async () => {
        throw new Error('disk');
      },
    ],
  ])('closes the panel with an error on %s', async (_name, remove) => {
    const { button, hook } = setup();
    const target = makeTarget({ remove });
    await act(() => hook.current.start(target, button));
    await act(() => hook.current.confirm(target, onRemoved));
    expect(hook.current.openKey).toBeNull();
    expect(hook.current.errorKey).toBe('category:a');
    expect(button).toHaveFocus();
  });

  it('reports an error without opening a panel when usage cannot be read', async () => {
    const { button, hook } = setup();
    const target = makeTarget({
      check: async () => {
        throw new Error('disk');
      },
    });
    await act(() => hook.current.start(target, button));
    expect(hook.current.openKey).toBeNull();
    expect(hook.current.errorKey).toBe('category:a');
  });
});
