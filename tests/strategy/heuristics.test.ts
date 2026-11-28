import { describe, expect, it } from 'vitest';
import type { CardId } from '../../src/engine/cards';
import { legalPlays } from '../../src/engine/legality';
import { type InfoSet, infoSet } from '../../src/knowledge/infoset';
import { HEURISTICS, type Heuristic, buildPlayCtx, registerHeuristics, scoreCard } from '../../src/strategy/heuristics';
import { playDeal } from '../knowledge/helpers';

// Taker is seat 0; `trick` is the current partial trick.
function info(seat: number, hand: CardId[], trick: { seat: number; card: CardId }[], completed = 0): InfoSet {
  const done = Array.from({ length: completed }, () => ({ leader: 0, cards: [], winner: 0 }));
  return {
    seat, dealer: 3, hand, contract: 'garde', taker: 0,
    bids: [], chienSeen: [], myEcart: [], shownEcartTrumps: [], poignees: [], chelemAnnounced: false,
    tricks: [...done, { leader: trick[0]?.seat ?? seat, cards: trick, winner: null }],
    phase: 'play',
  };
}

const h = (id: string, weight: number, extra: Partial<Heuristic> = {}): Heuristic => ({
  id, role: 'any', phase: 'endgame', confidence: 'sourced',
  score: () => ({ id, text: `raison ${id}`, weight, confidence: extra.confidence ?? 'sourced' }),
  ...extra,
});

describe('buildPlayCtx', () => {
  it('reads the current trick, legal cards, seat position and trick number from a real deal', () => {
    const s = playDeal('garde', 6);
    const seat = s.turn;
    const ctx = buildPlayCtx(infoSet(s, seat));
    const cur = s.tricks[s.tricks.length - 1];
    expect(ctx.trick).toEqual(cur.cards);
    expect(ctx.seatPosition).toBe(cur.cards.length);
    expect(ctx.trickNo).toBe(s.tricks.length);
    expect(ctx.legal).toEqual(legalPlays(s.hands[seat], cur.cards).legal);
    expect(ctx.role).toBe(seat === s.taker ? 'taker' : 'defense');
  });

  it('partnerWinning: true for a defender when another defender wins, never for the taker', () => {
    const trick = [{ seat: 1, card: 'H10' }, { seat: 2, card: 'H05' }];
    const d = buildPlayCtx(info(3, ['H02', 'T05'], trick, 4));
    expect(d.partnerWinning).toBe(true);
    expect(d.seatPosition).toBe(2);
    expect(d.trickNo).toBe(5);
    expect(d.legal).toEqual(['H02']);
    expect(buildPlayCtx(info(3, ['H02'], [{ seat: 0, card: 'H10' }, { seat: 1, card: 'H05' }])).partnerWinning).toBe(false);
    expect(buildPlayCtx(info(0, ['H02'], [{ seat: 2, card: 'H10' }, { seat: 3, card: 'H05' }])).partnerWinning).toBe(false);
  });

  it('an Excuse lead then a real card: the real card sets the suit and the winner', () => {
    const ctx = buildPlayCtx(info(3, ['H02', 'T05'], [{ seat: 1, card: 'EX' }, { seat: 2, card: 'H10' }]));
    expect(ctx.seatPosition).toBe(2);
    expect(ctx.legal).toEqual(['H02']);
    expect(ctx.partnerWinning).toBe(true);
    expect(buildPlayCtx(info(0, ['H02'], [{ seat: 1, card: 'EX' }, { seat: 2, card: 'H10' }])).partnerWinning).toBe(false);
  });

  it('partnerWinning is false on an Excuse-only trick; leading gives position 0', () => {
    expect(buildPlayCtx(info(2, ['H02'], [{ seat: 1, card: 'EX' }])).partnerWinning).toBe(false);
    const lead = buildPlayCtx(info(1, ['H02', 'T05'], []));
    expect(lead.seatPosition).toBe(0);
    expect(lead.legal).toEqual(['H02', 'T05']);
    expect(lead.trickNo).toBe(1);
  });
});

describe('scoreCard', () => {
  const ctx = buildPlayCtx(info(1, ['H02', 'T05'], []));

  it('sums weights, halves disputed ones, sorts reasons by |weight|', () => {
    const r = scoreCard(ctx, 'H02', [h('A', 1), h('B', -3, { confidence: 'disputed' }), h('C', 2)]);
    expect(r.score).toBe(1.5);
    expect(r.reasons.map((x) => [x.id, x.weight])).toEqual([['C', 2], ['B', -1.5], ['A', 1]]);
  });

  it('skips heuristics of the other role, the wrong phase, or returning null', () => {
    const none: Heuristic = { ...h('N', 5), score: () => null };
    const r = scoreCard(ctx, 'H02', [h('T', 5, { role: 'taker' }), h('F', 5, { phase: 'follow' }), none, h('L', 1, { phase: 'lead', role: 'defense' })]);
    expect(r.reasons.map((x) => x.id)).toEqual(['L']);
    expect(r.score).toBe(1);
  });

  it('registerHeuristics adds each heuristic once', () => {
    const x = h('X-TEST', 1);
    const before = HEURISTICS.length;
    registerHeuristics([x]);
    registerHeuristics([x]);
    expect(HEURISTICS.length).toBe(before + 1);
    expect(scoreCard(ctx, 'H02').reasons.some((r) => r.id === 'X-TEST')).toBe(true);
    HEURISTICS.splice(HEURISTICS.indexOf(x), 1);
  });
});
