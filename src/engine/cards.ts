export type Suit = 'S' | 'H' | 'D' | 'C';
export type CardId = string;

const SUITS: readonly Suit[] = ['S', 'H', 'D', 'C'];
const pad = (n: number): string => String(n).padStart(2, '0');

export const ALL_CARDS: readonly CardId[] = [
  ...SUITS.flatMap((s) => Array.from({ length: 14 }, (_, i) => `${s}${pad(i + 1)}`)),
  ...Array.from({ length: 21 }, (_, i) => `T${pad(i + 1)}`),
  'EX',
];

export function suitOf(c: CardId): Suit | 'T' | 'E' {
  if (c === 'EX') return 'E';
  return c[0] as Suit | 'T';
}

export function rankOf(c: CardId): number {
  return c === 'EX' ? 0 : parseInt(c.slice(1), 10);
}

export function isTrump(c: CardId): boolean {
  return c[0] === 'T';
}

export function isOudler(c: CardId): boolean {
  return c === 'EX' || c === 'T01' || c === 'T21';
}

export function isKing(c: CardId): boolean {
  return suitOf(c) !== 'T' && suitOf(c) !== 'E' && rankOf(c) === 14;
}

export function points(c: CardId): number {
  if (isOudler(c)) return 4.5;
  if (isTrump(c)) return 0.5;
  switch (rankOf(c)) {
    case 14: return 4.5;
    case 13: return 3.5;
    case 12: return 2.5;
    case 11: return 1.5;
    default: return 0.5;
  }
}

export const SUIT_NAMES: Record<Suit, string> = { S: 'Pique', H: 'Cœur', D: 'Carreau', C: 'Trèfle' };
export const SUIT_SYMBOL: Record<Suit, string> = { S: '♠', H: '♥', D: '♦', C: '♣' };
const RANK_NAMES: Record<number, string> = { 1: 'As', 11: 'Valet', 12: 'Cavalier', 13: 'Dame', 14: 'Roi' };

export function cardName(c: CardId): string {
  if (c === 'EX') return 'Excuse';
  const r = rankOf(c);
  if (isTrump(c)) return r === 1 ? 'Petit' : `${r} d'atout`;
  return `${RANK_NAMES[r] ?? String(r)} de ${SUIT_NAMES[suitOf(c) as Suit]}`;
}

const SUIT_ORDER: Record<string, number> = { S: 0, H: 1, C: 2, D: 3 };

/** Excuse first, then trumps descending, then suits S, H, C, D each descending. */
export function sortHand(cards: readonly CardId[]): CardId[] {
  const group = (c: CardId): number => (c === 'EX' ? -2 : isTrump(c) ? -1 : SUIT_ORDER[suitOf(c)]);
  return [...cards].sort((a, b) => group(a) - group(b) || rankOf(b) - rankOf(a));
}

export function isPetitSec(hand: readonly CardId[]): boolean {
  return hand.includes('T01') && !hand.includes('EX') && hand.filter(isTrump).length === 1;
}
