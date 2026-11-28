import { useEffect, useRef } from 'preact/hooks';

/** Open dialogs, innermost last: only the innermost one reacts to Escape. */
const stack: object[] = [];

/**
 * Dialog behaviour: focus moves into the dialog on open (and back on close), Escape closes it.
 * Attach the returned ref to the dialog element (give it tabIndex={-1}).
 */
export function useDialog<T extends HTMLElement>(onClose?: () => void) {
  const ref = useRef<T>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const me = {};
    stack.push(me);
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && stack[stack.length - 1] === me && close.current) {
        e.preventDefault();
        close.current();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      stack.splice(stack.indexOf(me), 1);
      previous?.focus?.();
    };
  }, []);
  return ref;
}
