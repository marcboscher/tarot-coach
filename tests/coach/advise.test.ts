import { ledSuit } from '../../src/engine/legality';
import { describe, expect, it } from 'vitest';
import { humanAct, isHumanTurn, nextDeal, stepComputer } from '../../src/app/controller';
import { type Match, newMatch } from '../../src/app/match';
import { advise, explainMove } from '../../src/coach/coach';
import { fromHeuristic } from '../../src/coach/explain';
import { DEF47_ALSO, DEF47_CHARGE, DEF47_CHARGE_POIGNEE, DEF55_SLIPS, DEF55_WINS } from '../../src/strategy/heuristics/defense';
import { GEN05_LAST_WINS, GEN05_SURE_TRUMP } from '../../src/strategy/heuristics/general';
import { buildPlayCtx } from '../../src/strategy/heuristics/index';
import type { Reason } from '../../src/strategy/types';
import { type CardId, isTrump, rankOf, suitOf } from '../../src/engine/cards';
import { type Action, type GameState, apply, legalActions, newDeal, pendingActor } from '../../src/engine/game';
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

/** Declining a chelem or a poignée is explained by the reasons against declaring. */
const declines = (a: Action) => (a.type === 'chelem' && !a.announce) || (a.type === 'poignee' && a.cards === null);

function playInfo(o: { seat: number; taker: number; contract: InfoSet['contract']; hand: CardId[]; myEcart?: CardId[]; tricks?: InfoSet['tricks'] }): InfoSet {
  return {
    seat: o.seat, dealer: 3, hand: o.hand, contract: o.contract, taker: o.taker, bids: [{ seat: o.taker, bid: o.contract! }],
    chienSeen: [], myEcart: o.myEcart ?? [], shownEcartTrumps: [], poignees: [], chelemAnnounced: false,
    tricks: o.tricks ?? [{ leader: 0, cards: [], winner: null }], phase: 'play',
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

  it('tracking: trumps outstanding equal infer().trumpsOut, kings, points; at most 6 lines', () => {
    const s = humanPlayState((st) => st.tricks.length >= 8);
    const info = infoSet(s, 0);
    const a = advise(info);
    const line = trumpLine(a.tracking);
    expect(line).toBeDefined();
    expect(Number(/(\d+)/.exec(line!)![1])).toBe(infer(info).trumpsOut);
    expect(a.tracking.some((l) => l.startsWith('Rois tombés'))).toBe(true);
    expect(a.tracking.some((l) => /^Points dans les plis : preneur \d/.test(l))).toBe(true);
    expect(a.tracking.length).toBeLessThanOrEqual(6);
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

  it('on a Garde Sans the trump count is a maximum and the big trumps named are only "peut-être" out', () => {
    const s = humanPlayState((st) => st.contract === 'garde_sans' || st.contract === 'garde_contre');
    const line = trumpLine(advise(infoSet(s, 0)).tracking)!;
    expect(line).toMatch(/au plus \d+\b.*\(d'autres sont peut-être au chien\)/);
    // A Garde Sans defender without the 18: the 18 may well be in the unseen chien.
    const gs = playInfo({ seat: 2, taker: 1, contract: 'garde_sans', hand: ['T05', 'S01', 'S02'] });
    const gsLine = trumpLine(advise(gs).tracking)!;
    expect(gsLine).toMatch(/^Atouts restants chez les autres : au plus \d+, dont peut-être le 21, le 20, le 19, le 18 et le Petit \(d'autres sont peut-être au chien\)$/);
    expect(advise(gs).tracking.find((l) => l.startsWith('Points'))).toMatch(/preneur 0 \+ le chien, défense 0 ;/);
  });

  it('points line: the taker sees his écart points, a Garde Contre chien counts for the defence', () => {
    const tk = playInfo({ seat: 0, taker: 0, contract: 'garde', hand: ['T05'], myEcart: ['S13', 'S02', 'H03', 'H04', 'D05', 'D06'] });
    expect(advise(tk).tracking.find((l) => l.startsWith('Points'))).toMatch(/^Points dans les plis : preneur 0 \+ écart 6, défense 0 ; vous visez au plus 56/);
    const def = playInfo({ seat: 2, taker: 1, contract: 'garde', hand: ['T05'] });
    expect(advise(def).tracking.find((l) => l.startsWith('Points'))).toMatch(/preneur 0 \+ son écart, défense 0 ; le preneur vise/);
    const gc = playInfo({ seat: 2, taker: 1, contract: 'garde_contre', hand: ['T05'] });
    expect(advise(gc).tracking.find((l) => l.startsWith('Points'))).toMatch(/preneur 0, défense 0 \+ le chien ;/);
  });

  it("points line: the taker's target counts the 21 known in his hand (chien, poignée) and the Excuse only once played", () => {
    const line = (i: InfoSet) => advise(i).tracking.find((l) => l.startsWith('Points'))!;
    // The 21 was in a Prise chien: it cannot be discarded nor captured, so the taker needs at most 51.
    const def = { ...playInfo({ seat: 2, taker: 1, contract: 'prise', hand: ['T05', 'S01'] }), chienSeen: ['T21', 'S02', 'S03', 'H02', 'D02', 'C02'] };
    expect(line(def)).toMatch(/le preneur vise au plus 51 \(1 oudler assuré\)/);
    // The taker himself holds the 21 and the Excuse: only the 21 is sure (an Excuse kept to the last trick goes to
    // its winner), so 51 at most.
    const tk = playInfo({ seat: 0, taker: 0, contract: 'garde', hand: ['T21', 'EX', 'T05'] });
    expect(line(tk)).toMatch(/vous visez au plus 51 \(1 oudler assuré\)/);
    // Once the taker has played the Excuse before the last trick, it is his.
    const played = playInfo({
      seat: 0, taker: 0, contract: 'garde', hand: ['T21', 'T05'],
      tricks: [{ leader: 0, cards: [{ seat: 0, card: 'EX' }, { seat: 1, card: 'S03' }, { seat: 2, card: 'S04' }, { seat: 3, card: 'S06' }], winner: 3 },
        { leader: 3, cards: [], winner: null }],
    });
    expect(line(played)).toMatch(/vous visez au plus 41 \(2 oudlers assurés\)/);
    // A defender holding the 21 and the Excuse, the Petit already won by the defence: no oudler for the taker.
    const done = playInfo({
      seat: 2, taker: 1, contract: 'garde', hand: ['T21', 'EX', 'S05'],
      tricks: [{ leader: 1, cards: [{ seat: 1, card: 'T01' }, { seat: 2, card: 'T03' }, { seat: 3, card: 'T04' }, { seat: 0, card: 'T06' }], winner: 0 },
        { leader: 0, cards: [], winner: null }],
    });
    expect(line(done)).toMatch(/le preneur vise au plus 56 \(aucun oudler assuré pour l'instant\)/);
  });

  it('void line: "Vous n\'avez plus" when another seat is coached', () => {
    const info = playInfo({
      seat: 1, taker: 1, contract: 'garde', hand: ['T05'],
      tricks: [{ leader: 2, cards: [{ seat: 2, card: 'S05' }, { seat: 3, card: 'S06' }, { seat: 0, card: 'T03' }, { seat: 1, card: 'S07' }], winner: 0 }, { leader: 0, cards: [], winner: null }],
    });
    expect(advise(info).tracking).toContain("Vous n'avez plus de Pique.");
  });

  it('"Pourquoi" only holds reasons for the recommendation (or a neutral true line)', () => {
    let neutral = 0;
    for (let seed = 1; seed < 25; seed++) {
      let s = newDeal(seed, 3);
      while (pendingActor(s) !== null) {
        const seat = pendingActor(s) as number;
        if (seat === 0) {
          const a = advise(infoSet(s, 0));
          if (!declines(a.recommended)) {
            for (const r of a.why) expect(r.weight > 0 || (r.id === 'NEUTRE' && r.weight === 0)).toBe(true);
          }
          if (a.why.some((r) => r.id === 'NEUTRE')) neutral++;
          if (s.phase === 'play' && legalActions(s).length === 1) expect(a.why.map((r) => r.text)).toEqual(['Seule carte jouable.']);
        }
        s = apply(s, decide(infoSet(s, seat)).action);
      }
    }
    expect(neutral).toBeGreaterThan(0);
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

  it('reads no hidden hand: identical output after rotating all three hidden hands (the explained seats\' trumps move too)', () => {
    let checked = 0;
    for (let seed = 1; seed < 20 && checked < 3; seed++) {
      const s = playUntil(seed, 3, (st) => st.phase === 'play' && st.tricks.length >= 6);
      if (s.phase !== 'play') continue;
      const rot: GameState = { ...s, hands: [s.hands[0], s.hands[2], s.hands[3], s.hands[1]] };
      expect(rot.hands[1].filter(isTrump)).not.toEqual(s.hands[1].filter(isTrump));
      expect(infoSet(rot, 0)).toEqual(infoSet(s, 0));
      for (const { trick, seat } of everyPlayed(s)) expect(explainMove(rot, trick, seat)).toEqual(explainMove(s, trick, seat));
      checked++;
    }
    expect(checked).toBe(3);
  });

  it('the Excuse on the last trick is not called "before the last trick"', () => {
    const s = playUntil(2, 3, () => false);
    // Move the Excuse to Est's slot of the last trick (swapping it with the card there): only the trick record matters.
    const at = s.tricks.flatMap((t, i) => t.cards.map((p, j) => ({ i, j, p }))).find((x) => x.p.card === 'EX')!;
    const j17 = s.tricks[17].cards.findIndex((p) => p.seat === 1);
    const other = s.tricks[17].cards[j17].card;
    const tricks = s.tricks.map((t, i) => ({
      ...t,
      cards: t.cards.map((p, j) => (i === 17 && j === j17 ? { ...p, card: 'EX' } : i === at.i && j === at.j ? { ...p, card: other } : p)),
    }));
    const e = explainMove({ ...s, tricks }, 17, 1);
    expect(e.text).not.toMatch(/avant le dernier pli/);
    expect(e.text).toMatch(/^Est n'avait plus que l'Excuse : jouée au dernier pli/);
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
      if (!declines(a.recommended)) expect(rec.coachReasons.every((r) => r.weight > 0 || r.id === 'NEUTRE')).toBe(true);
      n++;
    }
    expect(n).toBeGreaterThan(5);
  });
});

describe('explainMove: each whitelisted heuristic branch has its sentence', () => {
  // Nord (2) defends against Est (1); you (0) led the Roi de Cœur, Est followed.
  const info = playInfo({
    seat: 2, taker: 1, contract: 'garde', hand: ['H13'],
    tricks: [{ leader: 0, cards: [{ seat: 0, card: 'H14' }, { seat: 1, card: 'H02' }], winner: null }],
  });
  const ctx = buildPlayCtx(info);
  const r = (id: string, weight: number): Reason => ({ id, text: '', weight, confidence: 'sourced' });
  const cases: [string, number, CardId, RegExp][] = [
    ['DEF-47', DEF47_CHARGE, 'H13', /^Nord a probablement chargé la Dame de Cœur \(3,5 points\) parce que vous étiez sûr de remporter le pli\.$/],
    ['DEF-47', DEF47_CHARGE_POIGNEE, 'H13', /^Nord a probablement chargé la Dame de Cœur/],
    ['DEF-55', DEF55_WINS, 'T01', /^Nord a probablement joué le Petit maintenant parce que le preneur ne pouvait plus surcouper/],
    ['DEF-55', DEF55_SLIPS, 'T01', /^Nord a probablement glissé le Petit sous l'atout de vous, sûr de gagner/],
    ['TKR-14', 40, 'T01', /^Nord a probablement coupé avec le Petit parce qu'aucun adversaire après lui ne pouvait surcouper/],
    ['DEF-23', 12, 'S02', /^Nord joue probablement dans la coupe du preneur : il n'a plus de Pique et devrait couper s'il lui reste de l'atout/],
    ['DEF-05', 8, 'S02', /^Nord rejoue probablement Pique, la couleur qu'un partenaire a ouverte avec le Roi\.$/],
    ['GEN-02', 12, 'S10', /^Nord joue le 10 de Pique, maître à Pique, quand le preneur n'a plus d'atout : un pli sûr\.$/],
    ['GEN-05', GEN05_LAST_WINS, 'H13', /^Nord joue en dernier et prend le pli avec la Dame de Cœur\.$/],
    ['GEN-05', GEN05_SURE_TRUMP, 'T15', /^Nord prend probablement avec le 15 d'atout parce qu'aucun adversaire après lui ne peut surcouper\.$/],
    ['DEF-70', 6, 'EX', /^Nord place probablement l'Excuse sur un pli que le preneur est en train de gagner/],
  ];
  for (const [id, weight, card, re] of cases) {
    it(`${id} (${weight})`, () => expect(fromHeuristic(r(id, weight), ctx, 'Nord', card)?.text).toMatch(re));
  }
  it('other branches are not explained', () => {
    expect(fromHeuristic(r('DEF-47', DEF47_ALSO), ctx, 'Nord', 'H13')).toBeNull();
    expect(fromHeuristic(r('GEN-05', 3), ctx, 'Nord', 'H13')).toBeNull();
    expect(fromHeuristic(r('DEF-55', -20), ctx, 'Nord', 'T01')).toBeNull();
    expect(fromHeuristic(r('MIS-10', 5), ctx, 'Nord', 'H13')).toBeNull();
  });

  it('tracking lists the suits already led (with counts) and those not yet opened', () => {
    const s = humanPlayState((st) => st.tricks.filter((t) => t.winner !== null).length >= 3);
    const info = infoSet(s, 0);
    const line = advise(info).tracking.find((l) => l.startsWith('Couleurs ouvertes'));
    expect(line).toBeDefined();
    const led: Record<string, number> = {};
    for (const t of info.tricks) {
      const suit = ledSuit(t.cards);
      if (suit && suit !== 'T') led[suit] = (led[suit] ?? 0) + 1;
    }
    const names: Record<string, string> = { S: 'Pique', H: 'Cœur', D: 'Carreau', C: 'Trèfle' };
    for (const [suit, n] of Object.entries(led)) expect(line).toContain(`${names[suit]} (${n} fois)`);
    for (const suit of ['S', 'H', 'D', 'C'].filter((x) => !led[x])) expect(line!.split('pas encore ouvertes')[1] ?? '').toContain(names[suit]);
  });
});
