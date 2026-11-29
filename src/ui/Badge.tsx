import type { ComponentChildren } from 'preact';
import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { TIP_LINGER_MS } from './IconButton';

export interface BadgeProps {
  /** Accessible name, and the tooltip's title. */
  label: string;
  /** One line explaining the badge. */
  hint: string;
  /** Where the tooltip opens, so it stays on screen: above and aligned to the badge's start or end, or below. */
  tip?: 'above-start' | 'above-end' | 'below';
  class: string;
  children: ComponentChildren;
}

/**
 * A small marker on a name plate (Donneur, Preneur) that explains itself: tooltip on mouse hover and
 * keyboard focus, and on touch a tap shows it for a moment (a badge has no action of its own).
 */
export function Badge({ label, hint, tip = 'above-start', class: cls, children }: BadgeProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const linger = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(linger.current), []);

  const down = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') return; // the mouse has hover
    clearTimeout(linger.current);
    setOpen(true);
    linger.current = setTimeout(() => setOpen(false), TIP_LINGER_MS);
  };

  return (
    <span class="tiphost badge" onPointerDown={down}>
      <span class={cls} role="img" tabIndex={0} aria-label={label} aria-describedby={`${id}-hint`}>
        {children}
      </span>
      <span role="tooltip" class={`tip tip--${tip}${open ? ' tip--open' : ''}`}>
        <span class="tip__title">
          <span class="tip__label">{label}</span>
        </span>
        <span id={`${id}-hint`} class="tip__hint">
          {hint}
        </span>
      </span>
    </span>
  );
}

/** The taker's crown, drawn so it sits exactly on the name's centre line (the ♛ glyph rides high). */
export function CrownIcon() {
  return (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
      <path d="M3 8.5 7.5 12 12 5l4.5 7L21 8.5 19.2 18H4.8L3 8.5Z" />
      <rect x="4.8" y="19.2" width="14.4" height="2" rx="0.6" />
      <circle cx="3" cy="7.6" r="1.5" />
      <circle cx="12" cy="4" r="1.5" />
      <circle cx="21" cy="7.6" r="1.5" />
    </svg>
  );
}
