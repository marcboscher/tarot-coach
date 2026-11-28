import { describe, expect, it } from 'vitest';
import { humanAct, isHumanTurn, nextDeal, stepComputer } from '../../src/app/controller';
import { type Match, newMatch } from '../../src/app/match';
import { advise, explainMove } from '../../src/coach/coach';
import { type CardId, isTrump, rankOf, suitOf } from '../../src/engine/cards';
import { type GameState, apply, legalActions, newDeal, pendingActor } from '../../src/engine/game';
import { infer } from '../../src/knowledge/inference';
import { type InfoSet, infoSet } from '../../src/knowledge/infoset';
import { bidAdvice } from '../../src/strategy/bidding';
import { decide } from '../../src/strategy/decide';
import { STRONG, WEAK } from '../strategy/hands';

/** Plays a deal with decide() at every seat until `stop` holds (or the deal ends). */
function playUntil(seed: number, dealer: number, stop: (s: GameState) => boolean): GameState {
  let s = newDeal(seed, dealer);
  while (pendingActor(s) !== null && !stop(s)) s = apply(s, decide(infoSet(s, pendingActor(s) as number)).action);
  return s;
}

/** First deal from `seed` reaching a card play by seat 0 (no poignée prompt) satisfying `stop`. */
function humanPlayState(stop: (s: GameState) => boolean, seed = 1): GameState {
  for (;; seed++) {
    const s = playUntil(seed, 3, (st) => st.phase === 'play' && st.turn === 0 && stop(st) && !legalActions(st).some((a) => a.type === 'poignee'));
    if (s.phase === 'play' && s.turn === 0) return s;
  }
}

function bidInfo(hand: CardId[]): InfoSet {
  return {
    seat: 0, dealer: 3, hand, contract: null, taker: null, bids: [], chienSeen: [], myEcart: [], shownEcartTrumps: [],
    poignees: [], chelemAnnounced: false, tricks: [], phase: 'bidding',
  };
}

const trumpLine = (lines: string[]) => lines.find((l) => l.startsWith('Atouts restants chez les autres'));

describe('advise', () => {
  it('at a bid, recommends bidAdvice.recommended with at most 3 reasons', () => {
    for (const hand of [STRONG, WEAK]) {
      const a = advise(bidInfo(hand));
      expect(a.recommended).toEqual({ type: 'bid', seat: 0, bid: bidAdvice(bidInfo(hand)).recommended });
      expect(a.why.length).toBeGreaterThan(0);
      expect(a.why.length).toBeLessThanOrEqual(3);
    }
  });

  it('at a card play, recommends a legal card, deterministically, with up to 3 reasons', () => {
    const s = humanPlayState((st) => st.tricks.length >= 5);
    const a = advise(infoSet(s, 0));
    expect(legalActions(s)).toContainEqual(a.recommended);
    expect(a.recommended).toEqual(decide(infoSet(s, 0)).action);
    expect(a.why.length).toBeLessThanOrEqual(3);
    expect(advise(infoSet(s, 0))).toEqual(a);
  });

  it('an alternative, when given, is another legal option with a reason it is worse', () => {
    let found = 0;
    for (let seed = 1; seed < 15; seed++) {
      const s = humanPlayState((st) => st.tricks.length >= 3, seed);
      const a = advise(infoSet(s, 0));
      if (!a.alternative) continue;
      found++;
      expect(a.alternative.action).not.toEqual(a.recommended);
      expect(legalActions(s)).toContainEqual(a.alternative.action);
      expect(a.alternative.whyWorse.length).toBeGreaterThan(10);
    }
    expect(found).toBeGreaterThan(0);
  });

  it('tracking: trumps outstanding equal infer().trumpsOut, kings, points; at most 5 lines', () => {
    const s = humanPlayState((st) => st.tricks.length >= 8);
    const info = infoSet(s, 0);
    const a = advise(info);
    const line = trumpLine(a.tracking);
    expect(line).toBeDefined();
    expect(Number(/(\d+)/.exec(line!)![1])).toBe(infer(info).trumpsOut);
    expect(a.tracking.some((l) => l.startsWith('Rois tombés'))).toBe(true);
    expect(a.tracking.some((l) => /^Points dans les plis : preneur \d/.test(l))).toBe(true);
    expect(a.tracking.length).toBeLessThanOrEqual(5);
  });

  it('tracking names the known voids per seat', () => {
    const s = humanPlayState((st) => {
      const inf = infer(infoSet(st, 0));
      return [1, 2, 3].some((seat) => inf.voids[seat].size > 0);
    });
    const inf = infer(infoSet(s, 0));
    const seat = [1, 2, 3].find((x) => inf.voids[x].size > 0)!;
    const name = ['Vous', 'Est', 'Nord', 'Ouest'][seat];
    expect(advise(infoSet(s, 0)).tracking.join('\n')).toMatch(new RegExp(`${name} n'a plus d`));
  });

  it('on a Garde Sans the trump count is a maximum (the chien was never seen)', () => {
    const s = humanPlayState((st) => st.contract === 'garde_sans' || st.contract === 'garde_contre');
    const line = trumpLine(advise(infoSet(s, 0)).tracking)!;
    expect(line).toMatch(/au plus \d+\b.*\(d'autres sont peut-être au chien\)/);
  });
});

/** Seats that ever failed to follow `suit`. */
function showedVoid(s: GameState, seat: number, suit: string): boolean {
  return s.tricks.some((t) => {
    const lead = t.cards.find((p) => p.card !== 'EX');
    if (!lead || suitOf(lead.card) !== suit) return false;
    const mine = t.cards.find((p) => p.seat === seat);
    return mine !== undefined && mine.card !== 'EX' && suitOf(mine.card) !== suit;
  });
}

/** Swaps a low unplayed card of one suit between seats 1 and 2: invisible to every other seat. */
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

function everyPlayed(s: GameState): { trick: number; seat: number }[] {
  return s.tricks.flatMap((t, i) => t.cards.map((p) => ({ trick: i, seat: p.seat })));
}

describe('explainMove', () => {
  it('reads no hidden hand: identical output after swapping unplayed cards between seats 1 and 2', () => {
    let checked = 0;
    for (let seed = 1; seed < 40 && checked < 3; seed++) {
      const s = playUntil(seed, 3, (st) => st.phase === 'play' && st.tricks.length >= 8);
      if (s.phase !== 'play') continue;
      const s2 = swapHidden(s);
      if (!s2) continue;
      expect(s2.hands[1]).not.toEqual(s.hands[1]);
      for (const { trick, seat } of everyPlayed(s)) expect(explainMove(s2, trick, seat)).toEqual(explainMove(s, trick, seat));
      checked++;
    }
    expect(checked).toBe(3);
  });

  it('names the seat and the card; uses "probablement" for inferred intentions; 1–2 reasons', () => {
    let probable = 0;
    for (let seed = 1; seed < 10; seed++) {
      const s = playUntil(seed, 3, () => false);
      if (s.phase !== 'done') continue;
      for (const { trick, seat } of everyPlayed(s)) {
        if (seat === 0) continue;
        const e = explainMove(s, trick, seat);
        expect(e.text).toMatch(/^(Est|Nord|Ouest|Le preneur|La défense)/);
        expect(e.reasons.length).toBeLessThanOrEqual(2);
        if (/probablement/.test(e.text)) probable++;
      }
    }
    expect(probable).toBeGreaterThan(0);
  });

  it('a seat that could not follow: the void is stated as a fact', () => {
    const s = playUntil(3, 3, () => false);
    const hit = everyPlayed(s).find(({ trick, seat }) => seat !== 0 && showedVoidAt(s, trick, seat));
    expect(hit).toBeDefined();
    expect(explainMove(s, hit!.trick, hit!.seat).text).toMatch(/n'a plus de (Pique|Cœur|Carreau|Trèfle)/);
  });
});

function showedVoidAt(s: GameState, trick: number, seat: number): boolean {
  const t = s.tricks[trick];
  const lead = t.cards.find((p) => p.card !== 'EX');
  const mine = t.cards.find((p) => p.seat === seat)!;
  return !!lead && lead.seat !== seat && mine.card !== 'EX' && suitOf(lead.card) !== suitOf(mine.card) && suitOf(lead.card) !== 'T';
}

describe('decision log', () => {
  it('humanAct records the coach recommendation and reasons for every human decision', () => {
    let m: Match = newMatch(777, 3);
    let n = 0;
    for (let guard = 0; guard < 300 && m.deals.length === 0; guard++) {
      if (m.current.phase === 'redeal' || m.current.phase === 'done') {
        m = nextDeal(m);
        continue;
      }
      if (!isHumanTurn(m)) {
        m = stepComputer(m);
        continue;
      }
      const a = advise(infoSet(m.current, 0));
      const own = legalActions(m.current).at(-1)!; // not necessarily the coach's choice
      m = humanAct(m, own);
      const rec = m.decisions.at(-1)!;
      expect(rec.humanAction).toEqual(own);
      expect(rec.coachAction).toEqual(a.recommended);
      expect(rec.coachReasons).toEqual(a.why);
      n++;
    }
    expect(n).toBeGreaterThan(5);
  });
});
