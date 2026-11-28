import { ALL_CARDS, type CardId, type Suit, isKing, isOudler, isTrump, points, rankOf, suitOf } from '../engine/cards';
import { ledSuit } from '../engine/legality';
import { LAST_TRICK } from '../engine/trick';
import type { InfoSet } from './infoset';

/**
 * Field semantics: `unseen`, `trumpsOut`, `kingsOut` and `oudlersOut` all mean "not in my hand and not yet
 * played", whether or not the location is known. `knownHolders` gives the location when it is certain.
 * On a Prise/Garde, a defender knows the taker kept every chien king, oudler or trump that was not
 * shown in the écart (those cards cannot be discarded otherwise): they stay in `unseen` and are mapped
 * to the taker in `knownHolders`. Other unplayed chien cards may be in the taker's hand or in his écart: they
 * stay in `unseen` (still possibly in play) with no known holder.
 */
export interface Inferences {
  played: Set<CardId>;
  unseen: CardId[];
  /** Trumps in `unseen` (T01-T21; the Excuse is not counted). */
  trumpsOut: number;
  /** Per seat: suits (and 'T') it is certainly out of. */
  voids: Record<number, Set<Suit | 'T'>>;
  /** A seat that undertrumped holds no trump above this rank (null = no information). */
  trumpCeiling: Record<number, number | null>;
  kingsOut: CardId[];
  oudlersOut: CardId[];
  /** Unplayed cards whose holder is certain, other than my own: poignée-shown cards, and (defender view) chien cards the taker had to keep. */
  knownHolders: Record<CardId, number>;
  /**
   * Card points of completed tricks credited to each side. The Excuse follows the engine (kept by its side for
   * 0.5 paid to the winner; on the last trick, to the winner unless a chelem is under way); the écart and the
   * chien are not included.
   */
  pointsWon: { taker: number; defense: number };
}

/** Mirrors the engine: chelem announced, or the taker plays the Excuse last having won tricks 1-17. */
export function chelemInProgress(info: InfoSet, lastCards: { seat: number; card: CardId }[]): boolean {
  if (info.chelemAnnounced) return true;
  const taker = info.taker;
  if (taker === null || !lastCards.some((p) => p.card === 'EX' && p.seat === taker)) return false;
  return info.tricks.slice(0, LAST_TRICK).every((t) => t.winner === taker);
}

export function infer(info: InfoSet): Inferences {
  const played = new Set<CardId>(info.tricks.flatMap((t) => t.cards.map((p) => p.card)));

  const known = new Set<CardId>([...info.hand, ...played, ...info.chienSeen, ...info.myEcart, ...info.shownEcartTrumps]);
  const knownHolders: Record<CardId, number> = {};
  // Defender view: chien kings/oudlers/trumps not shown in the écart are certainly in the taker's hand. Any other
  // chien card not played is either in his hand or in his écart: still possibly in play, location unknown.
  if (info.taker !== null && info.seat !== info.taker) {
    for (const c of info.chienSeen) {
      if (info.shownEcartTrumps.includes(c) || played.has(c)) continue;
      known.delete(c);
      if (isKing(c) || isOudler(c) || isTrump(c)) knownHolders[c] = info.taker;
    }
  }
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

  for (const pg of info.poignees) {
    if (pg.seat === info.seat) continue;
    for (const c of pg.cards) if (!played.has(c)) knownHolders[c] = pg.seat;
  }

  const pointsWon = { taker: 0, defense: 0 };
  info.tricks.forEach((t, idx) => {
    if (t.winner === null) return;
    const sideOf = (seat: number): 'taker' | 'defense' => (seat === info.taker ? 'taker' : 'defense');
    const winnerSide = sideOf(t.winner);
    for (const p of t.cards) {
      if (p.card !== 'EX') {
        pointsWon[winnerSide] += points(p.card);
        continue;
      }
      // Excuse: stays with the side that played it, which pays 0.5 to the winner's side.
      // Last trick: goes to the winner, unless a chelem is in progress.
      const ownerSide = sideOf(p.seat);
      if (idx === LAST_TRICK) {
        pointsWon[chelemInProgress(info, t.cards) ? ownerSide : winnerSide] += points(p.card);
      } else {
        pointsWon[ownerSide] += points(p.card);
        if (ownerSide !== winnerSide) {
          pointsWon[ownerSide] -= 0.5;
          pointsWon[winnerSide] += 0.5;
        }
      }
    }
  });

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
