import type { Action, GameState, Phase } from '../engine/game';
import { newDeal } from '../engine/game';
import type { Contract } from '../engine/scoring';
import type { Reason } from '../strategy/types';

export const MATCH_VERSION = 1;
export const HUMAN_SEAT = 0;

export interface DealSummary {
  seed: number;
  dealer: number;
  contract: Contract;
  taker: number;
  deltas: number[];
}

export interface DecisionRecord {
  dealIndex: number;
  phase: Phase;
  humanAction: Action;
  /** The coach's recommendation at that moment (`advise`), recorded silently. */
  coachAction: Action;
  coachReasons: Reason[];
  undone: boolean;
  /** Scores of the coach's and the human's actions in the same ranking (absent in older saves, or when the human's option was not ranked). */
  coachScore?: number;
  humanScore?: number;
  /** Seed of the deal the decision belongs to: tells a cancelled deal's decisions from the replayed slot's. */
  dealSeed?: number;
  /** 1-based trick number for a card play or poignée. */
  trickNo?: number;
}

export interface Match {
  version: 1;
  id: string;
  /** Root of every derived seed (deal seeds, computer-player rng). */
  seed: number;
  deals: DealSummary[];
  totals: number[];
  current: GameState;
  /** States just before each human action of the current deal (oldest first). */
  snapshots: GameState[];
  decisions: DecisionRecord[];
  /** Redeals so far in the current deal slot (all-pass / petit sec); part of the deal seed. */
  redeals: number;
}

/** 32-bit integer mix of several numbers (deterministic, order-sensitive). */
export function hashInts(...xs: number[]): number {
  let h = 0x9e3779b9;
  for (const x of xs) {
    h = Math.imul(h ^ (x >>> 0), 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
  }
  return h >>> 0;
}

export function dealSeed(matchSeed: number, dealIndex: number, redeals: number): number {
  return hashInts(matchSeed, dealIndex, redeals, 1);
}

function newId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  return c?.randomUUID ? c.randomUUID() : `m${Date.now().toString(36)}`;
}

export function newMatch(seed: number = Math.floor(Math.random() * 2 ** 32), firstDealer = 0): Match {
  return {
    version: MATCH_VERSION,
    id: newId(),
    seed,
    deals: [],
    totals: [0, 0, 0, 0],
    current: newDeal(dealSeed(seed, 0, 0), firstDealer),
    snapshots: [],
    decisions: [],
    redeals: 0,
  };
}
