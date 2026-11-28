import type { CardId } from '../../src/engine/cards';
import type { Contract } from '../../src/engine/scoring';
import type { Played } from '../../src/engine/legality';
import { trickWinner } from '../../src/engine/trick';
import type { GameState } from '../../src/engine/game';
import { type InfoSet, infoSet } from '../../src/knowledge/infoset';
import { type PlayCtx, buildPlayCtx } from '../../src/strategy/heuristics';

/** A crafted card-play situation. Seats: the taker is seat 0 unless `taker` says otherwise. */
export interface CtxSpec {
  /** Viewing seat (default: the taker). */
  seat?: number;
  taker?: number;
  hand: CardId[];
  /** Current partial trick, in play order (default: empty, I lead). */
  trick?: Played[];
  /** Completed tricks with their cards, in play order; the winner is computed. */
  completed?: Played[][];
  /** Completed tricks whose cards are irrelevant (no cards recorded), counted before `completed`. */
  emptyTricks?: number;
  /** Winner of the empty tricks (default: the seat after the taker, so no chelem looks in progress). */
  emptyWinner?: number;
  contract?: Contract;
  chienSeen?: CardId[];
  myEcart?: CardId[];
  shownEcartTrumps?: CardId[];
  poignees?: InfoSet['poignees'];
  chelemAnnounced?: boolean;
}

/** InfoSet for a crafted situation (fields not given are empty / defaults). */
export function buildInfo(spec: CtxSpec): InfoSet {
  const taker = spec.taker ?? 0;
  const seat = spec.seat ?? taker;
  const trick = spec.trick ?? [];
  const empty = Array.from({ length: spec.emptyTricks ?? 0 }, () => ({ leader: taker, cards: [] as Played[], winner: spec.emptyWinner ?? (taker + 1) % 4 }));
  const done = (spec.completed ?? []).map((cards) => ({ leader: cards[0].seat, cards, winner: trickWinner(cards) }));
  const leader = trick[0]?.seat ?? seat;
  return {
    seat,
    dealer: (taker + 3) % 4,
    hand: [...spec.hand],
    contract: spec.contract ?? 'garde',
    taker,
    bids: [],
    chienSeen: spec.chienSeen ?? [],
    myEcart: spec.myEcart ?? [],
    shownEcartTrumps: spec.shownEcartTrumps ?? [],
    poignees: spec.poignees ?? [],
    chelemAnnounced: spec.chelemAnnounced ?? false,
    tricks: [...empty, ...done, { leader, cards: [...trick], winner: null }],
    phase: 'play',
  };
}

export function buildCtx(spec: CtxSpec): PlayCtx {
  return buildPlayCtx(buildInfo(spec));
}

export function ctxFromState(s: GameState, seat: number): PlayCtx {
  return buildPlayCtx(infoSet(s, seat));
}
