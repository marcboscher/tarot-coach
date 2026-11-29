/** Default seat names: 0 bottom (you), 1 right, 2 top, 3 left. */
export const DEFAULT_NAMES = ['Vous', 'Est', 'Nord', 'Ouest'] as const;

/** Longest name kept (a plate holds about this much). */
export const NAME_MAX = 16;

/**
 * Seat names on screen, as the player set them (Paramètres). Read at render time everywhere, and updated
 * in place by `setSeatNames`, so a rename shows at once. Seat 0 is the player's own name on labels
 * (plate, score sheet); sentences still speak to the player as « vous ».
 */
export const SEAT_NAMES: string[] = [...DEFAULT_NAMES];

/** Applies the chosen names: trimmed, at most NAME_MAX characters, an empty one falls back to its default. */
export function setSeatNames(names: readonly string[]): void {
  for (let i = 0; i < 4; i++) SEAT_NAMES[i] = cleanName(names[i], i);
}

export function cleanName(name: unknown, seat: number): string {
  const t = typeof name === 'string' ? name.trim().slice(0, NAME_MAX) : '';
  return t || DEFAULT_NAMES[seat];
}

/** "de Nord", "d'Est", "d'Hélène" (seat 0 reads "de vous"). */
export function ofSeat(seat: number): string {
  if (seat === 0) return 'de vous';
  const name = SEAT_NAMES[seat];
  return /^[aeiouyhàâäéèêëîïôöûü]/i.test(name) ? `d'${name}` : `de ${name}`;
}
