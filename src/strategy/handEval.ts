import { type CardId, type Suit, cardName, isTrump, rankOf, suitOf } from '../engine/cards';

// Scale A (le-tarot.fr), strategy KB §2.1, on the 18 cards as dealt.

export const SUITS: readonly Suit[] = ['S', 'H', 'D', 'C'];
export const SUIT_NAMES: Record<Suit, string> = { S: 'Pique', H: 'Cœur', D: 'Carreau', C: 'Trèfle' };

export interface HandLine {
  label: string;
  pts: number;
}

export interface HandPoints {
  /** Scale A total, without shape points (used for Prise and Garde). */
  total: number;
  /** total + shape points (void 5, singleton 3, doubleton 1), used for Garde Sans and Garde Contre. */
  withShape: number;
  /** Per-component breakdown; sums to `total`. */
  lines: HandLine[];
}

const HONOURS: Record<number, number> = { 14: 6, 13: 3, 12: 2, 11: 1 };

export function suitLength(hand: readonly CardId[], s: Suit): number {
  return hand.filter((c) => suitOf(c) === s).length;
}

function petitPoints(trumps: number): { label: string; pts: number } {
  if (trumps >= 7) return { label: 'Petit (7 atouts ou plus)', pts: 8 };
  if (trumps === 6) return { label: 'Petit (6 atouts)', pts: 7 };
  if (trumps === 5) return { label: 'Petit (5 atouts)', pts: 6 };
  return { label: 'Petit (4 atouts ou moins)', pts: 0 };
}

/** Shape points per suit (KB §2.1): void 5, singleton 3, doubleton 1. Only for Garde Sans / Contre. */
export function shapeLines(hand: readonly CardId[]): HandLine[] {
  const out: HandLine[] = [];
  for (const s of SUITS) {
    const n = suitLength(hand, s);
    if (n === 0) out.push({ label: `Coupe à ${SUIT_NAMES[s]}`, pts: 5 });
    else if (n === 1) out.push({ label: `Singleton à ${SUIT_NAMES[s]}`, pts: 3 });
    else if (n === 2) out.push({ label: `Doubleton à ${SUIT_NAMES[s]}`, pts: 1 });
  }
  return out;
}

export function handPoints(hand18: readonly CardId[]): HandPoints {
  const lines: HandLine[] = [];
  const trumps = hand18.filter(isTrump).map(rankOf);
  const has = (c: CardId) => hand18.includes(c);

  if (has('T21')) lines.push({ label: 'Le 21', pts: 10 });
  if (has('EX')) lines.push({ label: "L'Excuse", pts: 7 });
  if (has('T01')) lines.push(petitPoints(trumps.length));
  if (trumps.length > 0) lines.push({ label: `${trumps.length} atout${trumps.length > 1 ? 's' : ''} × 2`, pts: 2 * trumps.length });

  const big = trumps.filter((r) => r >= 16);
  if (big.length > 0) lines.push({ label: `${big.length} gros atout${big.length > 1 ? 's' : ''}`, pts: 2 * big.length });
  const inSeq = big.filter((r) => big.includes(r - 1) || big.includes(r + 1)).length;
  if (inSeq > 0) lines.push({ label: `${inSeq} gros atouts en séquence`, pts: inSeq });

  for (const s of SUITS) {
    const cards = hand18.filter((c) => suitOf(c) === s);
    for (const rank of [14, 13, 12, 11]) {
      const c = cards.find((x) => rankOf(x) === rank);
      if (c) lines.push({ label: cardName(c), pts: HONOURS[rank] });
    }
    if (cards.some((c) => rankOf(c) === 14) && cards.some((c) => rankOf(c) === 13)) {
      lines.push({ label: `Mariage ${SUIT_NAMES[s]}`, pts: 1 });
    }
    if (cards.length >= 5) lines.push({ label: `Longue à ${SUIT_NAMES[s]} (${cards.length} cartes)`, pts: 5 + 2 * (cards.length - 5) });
  }

  const total = lines.reduce((sum, l) => sum + l.pts, 0);
  const withShape = total + shapeLines(hand18).reduce((sum, l) => sum + l.pts, 0);
  return { total, withShape, lines };
}
