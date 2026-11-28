/** Seat names on screen: 0 bottom, 1 right, 2 top, 3 left. */
export const SEAT_NAMES = ['Vous', 'Est', 'Nord', 'Ouest'] as const;

/** "Garde de Nord", "Prise d'Est"... (seat 0 reads "Votre Garde"). */
export const OF_SEAT = ['de vous', "d'Est", 'de Nord', "d'Ouest"] as const;

/** French number with a real minus sign and an explicit plus: +42, −126, 40,5. */
export function signed(n: number): string {
  const abs = Math.abs(n).toLocaleString('fr-FR');
  return n > 0 ? `+${abs}` : n < 0 ? `−${abs}` : '0';
}

export function num(n: number): string {
  return n.toLocaleString('fr-FR');
}
