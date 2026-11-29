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
