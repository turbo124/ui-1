import { useLayoutEffect, useRef } from 'react';

/** Debounce edits, but commit the latest pending snapshot on navigation. */
export function useDebouncedTableSave<T>({
  enabled,
  value,
  save,
  canSave,
}: {
  enabled: boolean;
  value: T;
  save: (value: T) => unknown;
  canSave: () => boolean;
}) {
  const latest = useRef({ save, canSave });
  const pending = useRef<(() => void) | undefined>(undefined);

  useLayoutEffect(() => {
    latest.current = { save, canSave };
  });

  useLayoutEffect(() => {
    if (!enabled) {
      pending.current = undefined;
      return;
    }
    const flush = () => {
      pending.current = undefined;
      if (latest.current.canSave()) {
        // Request helpers report failures. A failed background save must not
        // produce an unhandled rejection during navigation or logout.
        void Promise.resolve(latest.current.save(value)).catch(() => undefined);
      }
    };
    pending.current = flush;
    const timeout = setTimeout(flush, 1500);
    return () => clearTimeout(timeout);
  }, [enabled, value]);

  useLayoutEffect(() => () => pending.current?.(), []);
}
