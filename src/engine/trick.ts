import { type CardId, isTrump, rankOf, suitOf } from './cards';
import { type Played, ledSuit } from './legality';

export type Side = 'taker' | 'defense';

/** Index of the 18th and last trick. */
export const LAST_TRICK = 17;

/** Seat that wins the trick. The Excuse never wins unless `excuseWins` (chelem, last trick). */
export function trickWinner(trick: Played[], opts: { excuseWins?: boolean } = {}): number {
  if (opts.excuseWins) {
    const ex = trick.find((p) => p.card === 'EX');
    if (ex) return ex.seat;
  }
  const led = ledSuit(trick);
  const contenders = trick.filter((p) => p.card !== 'EX');
  const trumps = contenders.filter((p) => isTrump(p.card));
  const pool = trumps.length > 0 ? trumps : contenders.filter((p) => suitOf(p.card) === led);
  return pool.reduce((best, p) => (rankOf(p.card) > rankOf(best.card) ? p : best)).seat;
}

/** Winner so far of a partial trick; null while it holds no non-Excuse card. */
export function currentWinner(trick: Played[]): number | null {
  return trick.some((p) => p.card !== 'EX') ? trickWinner(trick) : null;
}

/**
 * Splits the played tricks into the two sides' piles (taker alone vs the three defenders).
 * `winner` of each trick is taken as given. The Excuse stays with its owner's side, with a
 * 0.5-point compensation to the trick winner's side, except on the last trick: it then goes
 * to the winner's side (no compensation), or stays with its owner during a chelem.
 */
export function collectPiles(
  tricks: { cards: Played[]; winner: number }[],
  taker: number,
  opts: { chelemAnnounced: boolean },
): { taker: CardId[]; defense: CardId[]; excuseAdjust: { taker: number; defense: number } } {
  const piles: Record<Side, CardId[]> = { taker: [], defense: [] };
  const adjust: Record<Side, number> = { taker: 0, defense: 0 };
  const sideOf = (seat: number): Side => (seat === taker ? 'taker' : 'defense');

  tricks.forEach((t, i) => {
    const winnerSide = sideOf(t.winner);
    for (const { seat, card } of t.cards) {
      if (card !== 'EX') {
        piles[winnerSide].push(card);
        continue;
      }
      const ownerSide = sideOf(seat);
      const isLast = i === LAST_TRICK;
      if (isLast && !opts.chelemAnnounced) {
        piles[winnerSide].push(card);
      } else {
        piles[ownerSide].push(card);
        if (!isLast && ownerSide !== winnerSide) {
          adjust[ownerSide] -= 0.5;
          adjust[winnerSide] += 0.5;
        }
      }
    }
  });

  return { taker: piles.taker, defense: piles.defense, excuseAdjust: adjust };
}
