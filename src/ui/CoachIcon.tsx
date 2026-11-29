/** The coach's mark: a mortarboard (learning, progressing). Drawn inline so it works offline; takes the text colour. */
export function CoachIcon({ size = '1.15em' }: { size?: string }) {
  return (
    <svg
      class="coach-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {/* Board */}
      <path d="M12 4 2 9l10 5 10-5-10-5Z" />
      {/* Cap under the board */}
      <path d="M6 11.2V15c0 1.7 2.7 3 6 3s6-1.3 6-3v-3.8" />
      {/* Tassel */}
      <path d="M22 9v5.5" />
      <path d="M21.2 14.5h1.6l-.3 2.3h-1l-.3-2.3Z" />
    </svg>
  );
}

/** The game plan's mark: a folded map with a dotted route to a destination ("plan" = map, and the route for the deal). */
export function PlanIcon({ size = '1.15em' }: { size?: string }) {
  return (
    <svg
      class="coach-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {/* Folded map */}
      <path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20V6.5Z" />
      <path d="M9 4v13.5M15 6.5V20" stroke-width="1" />
      {/* Route, from start to the flag */}
      <path d="M5.5 16.5c1.5-1 2.5-2.5 4.5-2.5s2.5-2.5 4.5-3.5 2.5-1.5 3.5-3" stroke-width="1.6" stroke-dasharray="1.6 2" />
      <circle cx="5.5" cy="16.5" r="1" fill="currentColor" stroke="none" />
      <path d="M18 7.5V4.2l2 .9-2 .9" stroke-width="1.4" />
    </svg>
  );
}
