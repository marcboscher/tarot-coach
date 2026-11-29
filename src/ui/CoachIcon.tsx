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

/** "Dernier pli": two stacked cards and a look-back clock (the trick just played). */
export function LastTrickIcon({ size = '1.15em' }: { size?: string }) {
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
      {/* Front card */}
      <rect x="2.5" y="7.5" width="9" height="13" rx="1.5" />
      {/* Card behind it */}
      <path d="M6 7.5V5a1.5 1.5 0 0 1 1.5-1.5h6A1.5 1.5 0 0 1 15 5v3.5" />
      {/* Look back: counter-clockwise arrow around a clock hand */}
      <path d="M12.5 16a4.5 4.5 0 1 0 4.5-4.5c-1.3 0-2.4.5-3.2 1.3L12.5 14" stroke-width="1.6" />
      <path d="M12.5 11v3h3" stroke-width="1.6" />
      <path d="M17 14v2.2l1.4.9" stroke-width="1.3" />
    </svg>
  );
}

/** "Continuer": the trick is left behind, play moves on (a card and a forward arrow). */
export function ContinueIcon({ size = '1.15em' }: { size?: string }) {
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
      {/* Card left behind */}
      <rect x="2.5" y="6" width="7" height="12" rx="1.3" stroke-width="1.4" />
      {/* Forward */}
      <path d="M12.5 12h9" stroke-width="2.2" />
      <path d="M17.5 7.5 22 12l-4.5 4.5" stroke-width="2.2" />
    </svg>
  );
}

/** "Consulter votre IA": a speech bubble with a small sparkle (a conversation with an assistant). */
export function AiIcon({ size = '1.15em' }: { size?: string }) {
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
      {/* Bubble */}
      <path d="M20 12.5c0 3.6-3.6 6.5-8 6.5-1.1 0-2.2-.2-3.1-.5L4 20l1.3-3.6C4.5 15.3 4 14 4 12.5 4 8.9 7.6 6 12 6" />
      {/* Sparkle */}
      <path d="M18 2.5c.3 1.9 1.1 2.7 3 3-1.9.3-2.7 1.1-3 3-.3-1.9-1.1-2.7-3-3 1.9-.3 2.7-1.1 3-3Z" fill="currentColor" stroke-width="1.2" />
    </svg>
  );
}
