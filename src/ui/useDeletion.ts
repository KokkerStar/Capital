import { useRef, useState } from 'react';

/** Treść panelu: pytanie o potwierdzenie albo powód blokady (D28). */
export interface DeletionCheck {
  blocked: boolean;
  text: string;
}

export interface DeletionTarget {
  /** Unikalny na ekranie, np. `holding:<id>`. */
  key: string;
  check: () => Promise<DeletionCheck>;
  /** `DeletionCheck` oznacza, że element zyskał historię po otwarciu panelu. */
  remove: () => Promise<'deleted' | 'notFound' | DeletionCheck>;
}

export interface Deletion {
  openKey: string | null;
  panel: DeletionCheck | null;
  errorKey: string | null;
  start: (target: DeletionTarget, button: HTMLElement) => Promise<void>;
  /** `onRemoved` po zniknięciu wiersza: przenosi fokus w miejsce, które zostaje. */
  confirm: (target: DeletionTarget, onRemoved: () => void) => Promise<void>;
  /** Akcja zastępcza z zablokowanego panelu (archiwizacja). */
  replace: (
    target: DeletionTarget,
    action: () => Promise<unknown>,
    onRemoved: () => void,
  ) => Promise<void>;
  close: () => void;
}

/** Stan usuwania dla całego ekranu, więc otwarty jest najwyżej jeden panel. */
export function useDeletion(): Deletion {
  const [open, setOpen] = useState<{ key: string; panel: DeletionCheck } | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const buttonRef = useRef<HTMLElement | null>(null);
  const requestRef = useRef(0);
  const busyRef = useRef(false);

  function close(): void {
    setOpen(null);
    buttonRef.current?.focus();
  }

  function fail(key: string): void {
    setErrorKey(key);
    close();
  }

  async function runOnce(key: string, action: () => Promise<void>): Promise<void> {
    if (busyRef.current) {
      return;
    }
    busyRef.current = true;
    try {
      await action();
    } catch {
      fail(key);
    } finally {
      busyRef.current = false;
    }
  }

  return {
    openKey: open?.key ?? null,
    panel: open?.panel ?? null,
    errorKey,
    close,
    async start(target, button) {
      requestRef.current += 1;
      const request = requestRef.current;
      buttonRef.current = button;
      setErrorKey(null);
      setOpen(null);
      try {
        const panel = await target.check();
        if (request === requestRef.current) {
          setOpen({ key: target.key, panel });
        }
      } catch {
        if (request === requestRef.current) {
          setErrorKey(target.key);
        }
      }
    },
    confirm: (target, onRemoved) =>
      runOnce(target.key, async () => {
        const result = await target.remove();
        if (result === 'deleted') {
          setOpen(null);
          onRemoved();
        } else if (result === 'notFound') {
          fail(target.key);
        } else {
          setOpen({ key: target.key, panel: result });
        }
      }),
    replace: (target, action, onRemoved) =>
      runOnce(target.key, async () => {
        await action();
        setOpen(null);
        onRemoved();
      }),
  };
}
