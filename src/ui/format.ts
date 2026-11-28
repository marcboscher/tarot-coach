export { OF_SEAT, SEAT_NAMES } from '../engine/seats';

/** French number with a real minus sign and an explicit plus: +42, −126, 40,5. */
export function signed(n: number): string {
  const abs = Math.abs(n).toLocaleString('fr-FR');
  return n > 0 ? `+${abs}` : n < 0 ? `−${abs}` : '0';
}

export function num(n: number): string {
  return n.toLocaleString('fr-FR');
}
