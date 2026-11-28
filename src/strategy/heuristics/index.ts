import type { CardId } from '../../engine/cards';
import { type Played, legalPlays } from '../../engine/legality';
import { currentWinner } from '../../engine/trick';
import { type Inferences, infer } from '../../knowledge/inference';
import type { InfoSet } from '../../knowledge/infoset';
import type { Reason } from '../types';

/** Everything a card-play heuristic may look at; built from the InfoSet only. */
export interface PlayCtx {
  info: InfoSet;
  inf: Inferences;
  /** Legal cards for this seat in the current trick. */
  legal: CardId[];
  /** Cards already played in the current trick (empty when leading). */
  trick: Played[];
  role: 'taker' | 'defense';
  /** Order in this trick: 0 = leader, 3 = last to play. */
  seatPosition: 0 | 1 | 2 | 3;
  /** A partner currently wins the trick (defenders' partners are the other defenders; the taker has none). */
  partnerWinning: boolean;
  /** 1-based number of the current trick (1..18). */
  trickNo: number;
}

/**
 * One KB card-play heuristic. `score` returns null when it does not apply to this card,
 * else a Reason whose `weight` is its score contribution (> 0 favours the card, < 0 avoids it)
 * and whose `text` explains, in French and naming the cards, why.
 * Phase: 'lead' applies when the trick is empty, 'follow' when it is not, 'endgame' always
 * (the heuristic itself checks `trickNo`).
 */
export interface Heuristic {
  id: string;
  role: 'taker' | 'defense' | 'any';
  phase: 'lead' | 'follow' | 'endgame';
  confidence: 'sourced' | 'own' | 'disputed';
  score(ctx: PlayCtx, card: CardId): Reason | null;
}

/** Weight multiplier for `[DISPUTED]` heuristics. */
export const DISPUTED_FACTOR = 0.5;

export const HEURISTICS: Heuristic[] = [];

/** Adds heuristics to the registry; registering the same object twice is a no-op. */
export function registerHeuristics(list: Heuristic[]): void {
  for (const h of list) if (!HEURISTICS.includes(h)) HEURISTICS.push(h);
}

export function buildPlayCtx(info: InfoSet): PlayCtx {
  if (info.taker === null) throw new Error('buildPlayCtx: no taker yet');
  const last = info.tricks[info.tricks.length - 1];
  const trick: Played[] = last && last.winner === null ? last.cards.map((p) => ({ ...p })) : [];
  const role = info.seat === info.taker ? 'taker' : 'defense';
  const winner = currentWinner(trick);
  return {
    info,
    inf: infer(info),
    legal: legalPlays(info.hand, trick).legal,
    trick,
    role,
    seatPosition: trick.length as PlayCtx['seatPosition'],
    partnerWinning: role === 'defense' && winner !== null && winner !== info.taker && winner !== info.seat,
    trickNo: info.tricks.filter((t) => t.winner !== null).length + 1,
  };
}

export function appliesTo(h: Heuristic, ctx: PlayCtx): boolean {
  if (h.role !== 'any' && h.role !== ctx.role) return false;
  if (h.phase === 'lead') return ctx.trick.length === 0;
  if (h.phase === 'follow') return ctx.trick.length > 0;
  return true;
}

/**
 * Sum of the applicable heuristics' weights for `card`; `[DISPUTED]` ones count half.
 * Returned reasons carry their effective weight and are sorted by decreasing |weight|.
 * Shared by decide() and the coach.
 */
export function scoreCard(ctx: PlayCtx, card: CardId, heuristics: readonly Heuristic[] = HEURISTICS): { score: number; reasons: Reason[] } {
  const reasons: Reason[] = [];
  for (const h of heuristics) {
    if (!appliesTo(h, ctx)) continue;
    const r = h.score(ctx, card);
    if (!r) continue;
    const disputed = h.confidence === 'disputed' || r.confidence === 'disputed';
    reasons.push(disputed ? { ...r, weight: r.weight * DISPUTED_FACTOR, confidence: 'disputed' } : r);
  }
  reasons.sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight));
  return { score: reasons.reduce((s, r) => s + r.weight, 0), reasons };
}
