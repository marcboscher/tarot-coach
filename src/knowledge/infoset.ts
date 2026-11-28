import type { CardId } from '../engine/cards';
import { type Bid, type GameState, type Phase, poigneePending } from '../engine/game';
import type { Played } from '../engine/legality';
import type { Contract } from '../engine/scoring';

export interface InfoTrick {
  leader: number;
  cards: Played[];
  winner: number | null;
}

/**
 * Everything one seat legitimately knows. Built field by field from the GameState (never spread),
 * so no other seat's hand and no unrevealed chien can leak. Coach and computer players read only this.
 */
export interface InfoSet {
  seat: number;
  dealer: number;
  /** This seat's current hand (the taker's is the post-écart hand). */
  hand: CardId[];
  contract: Contract | null;
  taker: number | null;
  bids: { seat: number; bid: Bid }[];
  /** The 6 chien cards, only once bidding is over on a Prise or a Garde (everyone sees them). */
  chienSeen: CardId[];
  /** The taker's own écart; empty for every other seat. */
  myEcart: CardId[];
  /** Trumps shown in the écart (public). */
  shownEcartTrumps: CardId[];
  /** Declared poignées with their shown cards (public). */
  poignees: GameState['poignees'];
  chelemAnnounced: boolean;
  /** This seat must still declare or decline its poignée before its first card (absent = false). */
  poigneePending?: boolean;
  /** Completed tricks plus the current partial one (winner null). */
  tricks: InfoTrick[];
  phase: Phase;
}

export function infoSet(s: GameState, seat: number): InfoSet {
  const chienRevealed = s.phase !== 'bidding' && (s.contract === 'prise' || s.contract === 'garde');
  const isTaker = s.taker === seat;
  return {
    seat,
    dealer: s.dealer,
    hand: [...s.hands[seat]],
    contract: s.contract,
    taker: s.taker,
    bids: s.bids.map((b) => ({ seat: b.seat, bid: b.bid })),
    chienSeen: chienRevealed ? [...s.chien] : [],
    myEcart: isTaker ? [...s.ecart] : [],
    shownEcartTrumps: [...s.shownEcartTrumps],
    poignees: s.poignees.map((p) => ({ seat: p.seat, cards: [...p.cards], size: p.size })),
    chelemAnnounced: s.chelemAnnounced,
    poigneePending: s.phase === 'play' && poigneePending(s, seat),
    tricks: s.tricks.map((t) => ({ leader: t.leader, cards: t.cards.map((p) => ({ seat: p.seat, card: p.card })), winner: t.winner })),
    phase: s.phase,
  };
}
