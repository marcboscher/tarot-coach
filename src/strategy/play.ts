import type { CardId } from '../engine/cards';
import type { InfoSet } from '../knowledge/infoset';
import './heuristics/all';
import { buildPlayCtx, scoreCard } from './heuristics/index';
import type { Reason } from './types';

/** Every legal card scored by the registered heuristics, best first (ties keep hand order). */
export function rankPlays(info: InfoSet): { card: CardId; score: number; reasons: Reason[] }[] {
  const ctx = buildPlayCtx(info);
  return ctx.legal
    .map((card) => ({ card, ...scoreCard(ctx, card) }))
    .sort((a, b) => b.score - a.score);
}
