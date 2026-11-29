import type { ComponentChildren } from 'preact';
import { useEffect, useId, useRef, useState } from 'preact/hooks';

/** A touch held this long shows the button's label instead of activating it. */
export const LONG_PRESS_MS = 450;
/** The label stays this long after the finger lifts. */
export const TIP_LINGER_MS = 2400;

export interface IconButtonProps {
  /** Accessible name, and the tooltip's title. */
  label: string;
  /** One line: what the button does (or why it is unavailable now). */
  hint: string;
  /** Shortcut as shown in the tooltip ("C", "Espace"). */
  shortcut?: string;
  /** Value of aria-keyshortcuts ("C", "Space Enter"). */
  keys?: string;
  icon: ComponentChildren;
  onClick?: () => void;
  disabled?: boolean;
  /** Gilt (the main action of the moment). */
  primary?: boolean;
  /** Where the tooltip opens: above the button (aligned to its end, or centred) or beside it. */
  tip?: 'above-end' | 'above' | 'side';
  class?: string;
}

/**
 * Icon-only button with its label one gesture away: tooltip on mouse hover and keyboard focus;
 * on touch, a long press shows the label and a one-line description without activating the button
 * (a disabled button shows it on a simple tap).
 */
export function IconButton({ label, hint, shortcut, keys, icon, onClick, disabled, primary, tip = 'above-end', class: cls }: IconButtonProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const press = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const linger = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** The long press showed the label: the click that follows the release is not an activation. */
  const swallow = useRef(false);

  useEffect(
    () => () => {
      clearTimeout(press.current);
      clearTimeout(linger.current);
    },
    [],
  );

  const down = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') return; // the mouse has hover
    swallow.current = false;
    clearTimeout(linger.current);
    clearTimeout(press.current);
    if (disabled) setOpen(true);
    else
      press.current = setTimeout(() => {
        swallow.current = true;
        setOpen(true);
      }, LONG_PRESS_MS);
  };
  const up = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') return;
    clearTimeout(press.current);
    clearTimeout(linger.current);
    linger.current = setTimeout(() => setOpen(false), TIP_LINGER_MS);
  };
  const click = (e: MouseEvent) => {
    if (swallow.current) {
      swallow.current = false;
      e.preventDefault();
      return;
    }
    setOpen(false);
    onClick?.();
  };

  return (
    <span
      class={`tiphost${cls ? ` ${cls}` : ''}`}
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={up}
      onContextMenu={(e) => {
        if (open || swallow.current) e.preventDefault(); // a long press is ours, not the system menu's
      }}
    >
      <button
        type="button"
        class={`iconbtn${primary ? ' iconbtn--primary' : ''}`}
        aria-label={label}
        aria-keyshortcuts={keys}
        aria-describedby={`${id}-hint`}
        disabled={disabled}
        onClick={click}
      >
        {icon}
      </button>
      <span id={id} role="tooltip" class={`tip tip--${tip}${open ? ' tip--open' : ''}`}>
        <span class="tip__title">
          <span class="tip__label">{label}</span>
          {shortcut && (
            <kbd class="tip__key" aria-hidden="true">
              {shortcut}
            </kbd>
          )}
        </span>
        <span id={`${id}-hint`} class="tip__hint">
          {hint}
        </span>
      </span>
    </span>
  );
}
