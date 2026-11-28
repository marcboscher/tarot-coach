import { describe, expect, it } from 'vitest';
import { type CardId, isTrump, rankOf, suitOf } from '../../src/engine/cards';
import { type GameState, apply, legalActions, newDeal, pendingActor } from '../../src/engine/game';
import { makeRng } from '../../src/engine/rng';
import { type InfoSet, infoSet } from '../../src/knowledge/infoset';
import { bidAdvice } from '../../src/strategy/bidding';
import { decide } from '../../src/strategy/decide';
import { suggestEcart } from '../../src/strategy/ecartAdvice';
import { rankPlays } from '../../src/strategy/play';
import { STRONG, WEAK } from './hands';

/** Plays a deal with decide() at every seat until `stop` holds (or the deal ends). */
function playUntil(seed: number, dealer: number, stop: (s: GameState) => boolean): GameState {
  let s = newDeal(seed, dealer);
  while (pendingActor(s) !== null && !stop(s)) {
    const seat = pendingActor(s) as number;
    s = apply(s, decide(infoSet(s, seat), {}).action);
  }
  return s;
}

/** First seed from `seed` whose deal reaches a card play (no poignée prompt) satisfying `stop`. */
function playState(seed: number, stop: (s: GameState) => boolean): GameState {
  for (;; seed++) {
    const s = playUntil(seed, 3, (st) => st.phase === 'play' && stop(st) && !legalActions(st).some((a) => a.type === 'poignee'));
    if (s.phase === 'play') return s;
  }
}

/** Seats that ever failed to follow `suit` in a completed or current trick. */
function showedVoid(s: GameState, seat: number, suit: string): boolean {
  return s.tricks.some((t) => {
    const lead = t.cards.find((p) => p.card !== 'EX');
    if (!lead || suitOf(lead.card) !== suit) return false;
    const mine = t.cards.find((p) => p.seat === seat);
    return mine !== undefined && mine.card !== 'EX' && suitOf(mine.card) !== suit;
  });
}

/**
 * Swaps a low (≤ 10) card of one plain suit between seats 1 and 2, in a suit both still hold and
 * neither has shown void in: both deals look identical to every other seat.
 */
function swapHidden(s: GameState): GameState | null {
  for (const suit of ['S', 'H', 'D', 'C']) {
    const low = (seat: number) => s.hands[seat].find((c) => !isTrump(c) && c !== 'EX' && suitOf(c) === suit && rankOf(c) <= 10);
    const a = low(1);
    const b = low(2);
    if (!a || !b || showedVoid(s, 1, suit) || showedVoid(s, 2, suit)) continue;
    const swap = (h: CardId[]) => h.map((c) => (c === a ? b : c === b ? a : c));
    return { ...s, hands: s.hands.map((h, i) => (i === 1 || i === 2 ? swap(h) : h)) };
  }
  return null;
}

function midDealOnTurn(seat: number): { s: GameState; s2: GameState } {
  for (let seed = 1; seed < 200; seed++) {
    const s = playUntil(seed, 3, (st) => st.phase === 'play' && st.tricks.length >= 6 && st.turn === seat && st.taker !== 1 && st.taker !== 2);
    if (s.phase !== 'play' || s.turn !== seat) continue;
    const s2 = swapHidden(s);
    if (s2) return { s, s2 };
  }
  throw new Error('no suitable mid-deal state');
}

describe('decide: hidden information (Review Focus 1)', () => {
  for (const seat of [0, 3]) {
    it(`seat ${seat}: swapping unplayed cards between seats 1 and 2 changes nothing`, () => {
      const { s, s2 } = midDealOnTurn(seat);
      expect(s2.hands[1]).not.toEqual(s.hands[1]);
      expect(infoSet(s2, seat)).toEqual(infoSet(s, seat));
      expect(decide(infoSet(s2, seat), {})).toEqual(decide(infoSet(s, seat), {}));
    });
  }
});

function bidInfo(hand: CardId[], bids: InfoSet['bids'] = []): InfoSet {
  return {
    seat: 0, dealer: 3, hand, contract: null, taker: null, bids, chienSeen: [], myEcart: [], shownEcartTrumps: [],
    poignees: [], chelemAnnounced: false, tricks: [], phase: 'bidding',
  };
}

describe('decide: bidding', () => {
  it('follows bidAdvice.recommended and ranks every option', () => {
    for (const hand of [STRONG, WEAK]) {
      const info = bidInfo(hand);
      const d = decide(info, {});
      expect(d.action).toEqual({ type: 'bid', seat: 0, bid: bidAdvice(info).recommended });
      expect(d.ranked).toHaveLength(5);
      expect(d.ranked[0].action).toEqual(d.action);
    }
  });

  it('never picks an impossible bid, even with rng and a large noise', () => {
    const info = bidInfo(WEAK, [{ seat: 1, bid: 'garde' }]);
    for (let i = 1; i < 30; i++) {
      const d = decide({ ...info, seat: 2 }, { rng: makeRng(i), noise: 10 });
      expect(d.action.type === 'bid' && (d.action.bid === 'passe' || d.action.bid === 'garde_sans' || d.action.bid === 'garde_contre')).toBe(true);
    }
  });
});

describe('decide: écart, chelem, poignée', () => {
  it('écart follows suggestEcart', () => {
    let seed = 1;
    let s = playUntil(seed, 3, (st) => st.phase === 'ecart');
    while (s.phase !== 'ecart') s = playUntil(++seed, 3, (st) => st.phase === 'ecart');
    expect(s.phase).toBe('ecart');
    const info = infoSet(s, s.turn);
    const d = decide(info, {});
    expect(d.action).toEqual({ type: 'ecart', seat: s.turn, cards: suggestEcart(info.hand, info.contract as 'garde').cards });
    expect(() => apply(s, d.action)).not.toThrow();
  });

  it('chelem: declines with an ordinary hand, the decline is ranked first', () => {
    const info: InfoSet = { ...bidInfo(STRONG), contract: 'garde', taker: 0, phase: 'announce' };
    const d = decide(info, {});
    expect(d.action).toEqual({ type: 'chelem', seat: 0, announce: false });
    expect(d.ranked.map((r) => r.action)).toContainEqual({ type: 'chelem', seat: 0, announce: true });
    expect(d.summary.length).toBeGreaterThan(0);
  });

  it('poignée prompt: declares the advised poignée before the first card, then plays', () => {
    const info: InfoSet = {
      ...bidInfo(STRONG), contract: 'garde', taker: 0, phase: 'play', poigneePending: true,
      bids: [{ seat: 0, bid: 'garde' }, { seat: 1, bid: 'passe' }, { seat: 2, bid: 'passe' }, { seat: 3, bid: 'passe' }],
      tricks: [{ leader: 0, cards: [], winner: null }],
    };
    const d = decide(info, {});
    expect(d.action.type).toBe('poignee');
    expect(d.action.type === 'poignee' && d.action.cards).toHaveLength(10);
    const after = decide({ ...info, poigneePending: false }, {});
    expect(after.action.type).toBe('play');
  });
});

describe('decide: poignée decline in a real deal', () => {
  it('after declining, the next decision is a play that apply accepts', () => {
    let s: GameState | null = null;
    for (let seed = 1; seed < 500 && !s; seed++) {
      const st = playUntil(seed, seed % 4, (x) => legalActions(x).some((a) => a.type === 'poignee'));
      if (st.phase === 'play') s = st;
    }
    expect(s).not.toBeNull();
    const seat = s!.turn;
    expect(infoSet(s!, seat).poigneePending).toBe(true);
    const declined = apply(s!, { type: 'poignee', seat, cards: null });
    expect(infoSet(declined, seat).poigneePending).toBe(false);
    const d = decide(infoSet(declined, seat), {});
    expect(d.action.type).toBe('play');
    expect(() => apply(declined, d.action)).not.toThrow();
  });
});

describe('decide: card play', () => {
  it('without rng picks the top of rankPlays; summary is positive reasons of the chosen card', () => {
    const s = playState(3, (st) => st.tricks.length >= 4);
    const info = infoSet(s, s.turn);
    const ranked = rankPlays(info);
    const d = decide(info, {});
    expect(d.action).toEqual({ type: 'play', seat: s.turn, card: ranked[0].card });
    for (let i = 1; i < ranked.length; i++) expect(ranked[i - 1].score).toBeGreaterThanOrEqual(ranked[i].score);
    expect(d.summary.length).toBeLessThanOrEqual(3);
    if (d.ranked[0].reasons.some((r) => r.weight > 0)) expect(d.summary.every((r) => r.weight > 0)).toBe(true);
  });

  it('with rng stays within the noise band and is reproducible', () => {
    const s = playState(4, (st) => st.tricks.length >= 3);
    const info = infoSet(s, s.turn);
    const best = rankPlays(info)[0].score;
    for (let i = 1; i < 20; i++) {
      const d = decide(info, { rng: makeRng(i) });
      const chosen = d.ranked.find((r) => JSON.stringify(r.action) === JSON.stringify(d.action));
      expect(chosen!.score).toBeGreaterThanOrEqual(best - 0.05 * Math.max(1, Math.abs(best)));
      expect(decide(info, { rng: makeRng(i) })).toEqual(d);
    }
  });
});
