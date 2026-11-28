import { ALL_CARDS, type CardId, type Suit, isKing, isOudler, isTrump, points, rankOf, suitOf } from '../engine/cards';
import { ledSuit } from '../engine/legality';
import type { InfoSet } from './infoset';

export interface Inferences {
  played: Set<CardId>;
  /** Not in my hand, not played, not a known chien/écart card: spread over the other seats (and the unseen chien). */
  unseen: CardId[];
  /** Unseen trumps (T01-T21; the Excuse is not counted). */
  trumpsOut: number;
  /** Per seat: suits (and 'T') it is certainly out of. */
  voids: Record<number, Set<Suit | 'T'>>;
  /** A seat that undertrumped holds no trump above this rank (null = no information). */
  trumpCeiling: Record<number, number | null>;
  kingsOut: CardId[];
  oudlersOut: CardId[];
  /** Cards shown in another seat's poignée and not yet played, mapped to that seat. */
  knownHolders: Record<CardId, number>;
  /** Card points of completed tricks credited to each side (Excuse and écart/chien subtleties ignored). */
  pointsWon: { taker: number; defense: number };
}

export function infer(info: InfoSet): Inferences {
  const played = new Set<CardId>(info.tricks.flatMap((t) => t.cards.map((p) => p.card)));

  const known = new Set<CardId>([...info.hand, ...played, ...info.chienSeen, ...info.myEcart, ...info.shownEcartTrumps]);
  const unseen = ALL_CARDS.filter((c) => !known.has(c));

  const voids: Record<number, Set<Suit | 'T'>> = { 0: new Set(), 1: new Set(), 2: new Set(), 3: new Set() };
  const trumpCeiling: Record<number, number | null> = { 0: null, 1: null, 2: null, 3: null };

  for (const trick of info.tricks) {
    trick.cards.forEach((p, i) => {
      if (p.card === 'EX') return; // The Excuse reveals nothing.
      const before = trick.cards.slice(0, i);
      const led = ledSuit(before);
      if (led === null) return; // Leading (or only the Excuse before): no constraint.
      const suit = suitOf(p.card) as Suit | 'T';
      if (suit !== led) {
        voids[p.seat].add(led);
        if (suit !== 'T') voids[p.seat].add('T');
      }
      if (suit === 'T') {
        const top = before.reduce((m, q) => (isTrump(q.card) ? Math.max(m, rankOf(q.card)) : m), 0);
        if (rankOf(p.card) < top) {
          const cur = trumpCeiling[p.seat];
          trumpCeiling[p.seat] = cur === null ? top : Math.min(cur, top);
        }
      }
    });
  }

  const knownHolders: Record<CardId, number> = {};
  for (const pg of info.poignees) {
    if (pg.seat === info.seat) continue;
    for (const c of pg.cards) if (!played.has(c)) knownHolders[c] = pg.seat;
  }

  const pointsWon = { taker: 0, defense: 0 };
  for (const t of info.tricks) {
    if (t.winner === null) continue;
    const side = t.winner === info.taker ? 'taker' : 'defense';
    for (const p of t.cards) pointsWon[side] += points(p.card);
  }

  return {
    played,
    unseen,
    trumpsOut: unseen.filter(isTrump).length,
    voids,
    trumpCeiling,
    kingsOut: unseen.filter(isKing),
    oudlersOut: unseen.filter(isOudler),
    knownHolders,
    pointsWon,
  };
}
