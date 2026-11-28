import { describe, expect, it } from 'vitest';
import {
  type Action,
  type Bid,
  type GameState,
  IllegalAction,
  apply,
  finalPiles,
  legalActions,
  newDeal,
  pendingActor,
} from '../../src/engine/game';
import { points } from '../../src/engine/cards';

const bid = (s: GameState, b: Bid) =>
  apply(s, { type: 'bid', seat: s.turn, bid: b });

/** Bids: first bidder takes `contract`, the others pass. */
function bidUp(s: GameState, contract: 'prise' | 'garde' | 'garde_sans' | 'garde_contre'): GameState {
  let st = bid(s, contract);
  for (let i = 0; i < 3; i++) st = bid(st, 'passe');
  return st;
}

function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    Object.values(o as object).forEach(deepFreeze);
  }
  return o;
}

function playOut(s0: GameState): GameState {
  let s = s0;
  let guard = 0;
  while (s.phase !== 'done' && s.phase !== 'redeal') {
    if (++guard > 500) throw new Error('no progress');
    s = apply(deepFreeze(s), legalActions(s)[0]);
  }
  return s;
}

/** First seed (>=1) whose deal is not a Petit sec redeal. */
function okDeal(dealer = 0, from = 1): GameState {
  for (let seed = from; ; seed++) {
    const s = newDeal(seed, dealer);
    if (s.phase === 'bidding') return s;
  }
}

describe('bidding', () => {
  it('starts with the seat after the dealer', () => {
    const s = okDeal(2);
    expect(s.phase).toBe('bidding');
    expect(pendingActor(s)).toBe(3);
  });
  it('all pass -> redeal', () => {
    let s = okDeal();
    for (let i = 0; i < 4; i++) s = bid(s, 'passe');
    expect(s.phase).toBe('redeal');
    expect(s.redealReason).toBe('all-pass');
    expect(pendingActor(s)).toBeNull();
    expect(legalActions(s)).toEqual([]);
  });
  it('enforces overbidding', () => {
    let s = okDeal();
    s = bid(s, 'garde');
    expect(() => bid(s, 'prise')).toThrow(IllegalAction);
    expect(() => bid(s, 'garde')).toThrow(IllegalAction);
    expect(legalActions(s).map((a) => (a as { bid: string }).bid)).toEqual(['passe', 'garde_sans', 'garde_contre']);
  });
  it('rejects the wrong actor', () => {
    const s = okDeal();
    expect(() => apply(s, { type: 'bid', seat: (s.turn + 1) % 4, bid: 'passe' })).toThrow('Ce n\'est pas votre tour.');
  });
  it('Garde -> écart with a 24-card taker hand', () => {
    const s = bidUp(okDeal(), 'garde');
    expect(s.phase).toBe('ecart');
    expect(s.taker).toBe(s.turn);
    expect(s.hands[s.taker!].length).toBe(24);
    expect(s.contract).toBe('garde');
  });
  it('petit sec at deal -> redeal', () => {
    let found = false;
    for (let seed = 1; seed < 3000 && !found; seed++) {
      const s = newDeal(seed, 0);
      if (s.phase === 'redeal') {
        found = true;
        expect(s.redealReason).toBe('petit-sec');
      }
    }
    expect(found).toBe(true);
  });
});

describe('écart and announce', () => {
  it('validates the écart and moves on to announce', () => {
    const s = bidUp(okDeal(), 'prise');
    const t = s.taker!;
    const act = legalActions(s)[0];
    expect(act.type).toBe('ecart');
    const bad: Action = { type: 'ecart', seat: t, cards: s.hands[t].slice(0, 5) };
    expect(() => apply(s, bad)).toThrow(IllegalAction);
    const n = apply(s, act);
    expect(n.phase).toBe('announce');
    expect(n.hands[t].length).toBe(18);
    expect(n.ecart.length).toBe(6);
    expect(pendingActor(n)).toBe(t);
    expect(() => apply(n, { type: 'chelem', seat: (t + 1) % 4, announce: true })).toThrow(IllegalAction);
  });
  it('Garde Sans / Garde Contre skip the écart', () => {
    for (const c of ['garde_sans', 'garde_contre'] as const) {
      const s = bidUp(okDeal(), c);
      expect(s.phase).toBe('announce');
      expect(s.hands[s.taker!].length).toBe(18);
    }
  });
  it('chelem announced -> taker leads; otherwise (dealer+1)%4 leads', () => {
    const s = bidUp(okDeal(0), 'garde_sans');
    const yes = apply(s, { type: 'chelem', seat: s.taker!, announce: true });
    expect(yes.phase).toBe('play');
    expect(yes.chelemAnnounced).toBe(true);
    expect(yes.tricks[0].leader).toBe(s.taker);
    const no = apply(s, { type: 'chelem', seat: s.taker!, announce: false });
    expect(no.tricks[0].leader).toBe(1);
    expect(no.turn).toBe(1);
  });
});

describe('poignée timing', () => {
  function playState(): GameState {
    const s0 = apply(bidUp(okDeal(0), 'garde_sans'), { type: 'chelem', seat: bidUp(okDeal(0), 'garde_sans').taker!, announce: false });
    const trumps = Array.from({ length: 10 }, (_, i) => `T${String(i + 2).padStart(2, '0')}`);
    const hands = s0.hands.map((h) => [...h]);
    hands[s0.turn] = [...trumps, 'S01', 'S02', 'S03', 'S04', 'S05', 'S06', 'S07', 'S08'];
    return { ...s0, hands };
  }
  it('offers only poignée actions before the first card', () => {
    const s = playState();
    const acts = legalActions(s);
    expect(acts.every((a) => a.type === 'poignee')).toBe(true);
    expect(acts.map((a) => (a as { cards: string[] | null }).cards?.length ?? null)).toEqual([null, 10]);
    expect(() => apply(s, { type: 'play', seat: s.turn, card: 'S01' })).toThrow(IllegalAction);
  });
  it('declining unlocks play; showing records it and validates cards', () => {
    const s = playState();
    const seat = s.turn;
    const declined = apply(s, { type: 'poignee', seat, cards: null });
    expect(declined.poigneeDecided[seat]).toBe(true);
    expect(legalActions(declined).every((a) => a.type === 'play')).toBe(true);
    expect(() => apply(declined, { type: 'poignee', seat, cards: null })).toThrow(IllegalAction);

    expect(() => apply(s, { type: 'poignee', seat, cards: ['T02', 'T03'] })).toThrow(IllegalAction);
    const shown = apply(s, legalActions(s)[1]);
    expect(shown.poignees).toEqual([{ seat, cards: expect.any(Array), size: 'simple' }]);
    expect(shown.poigneeDecided[seat]).toBe(true);
  });
  it('is not offered after the first card', () => {
    let s = playState();
    s = apply(s, { type: 'poignee', seat: s.turn, cards: null });
    const seat = s.turn;
    s = apply(s, { type: 'play', seat, card: 'S01' });
    expect(() => apply(s, { type: 'poignee', seat, cards: null })).toThrow(IllegalAction);
  });
});

describe('full deals', () => {
  it('random play-outs (seeds 1..50) reach done with consistent scoring', () => {
    for (let seed = 1; seed <= 50; seed++) {
      let s = newDeal(seed, seed % 4);
      if (s.phase === 'redeal') continue;
      // someone takes a Garde so that every deal is played
      s = bidUp(s, 'garde');
      const end = playOut(s);
      expect(end.phase).toBe('done');
      expect(end.tricks.length).toBe(18);
      expect(end.tricks.every((t) => t.cards.length === 4 && t.winner !== null)).toBe(true);
      const piles = finalPiles(end);
      const sum = (cs: string[]) => cs.reduce((a, c) => a + points(c), 0);
      expect(sum(piles.taker) + piles.excuseAdjust.taker + sum(piles.defense) + piles.excuseAdjust.defense).toBe(91);
      expect(piles.taker.length + piles.defense.length).toBe(78);
      expect(end.score!.takerPoints + sum(piles.defense) + piles.excuseAdjust.defense).toBe(91);
      expect(end.score!.deltas.reduce((a, b) => a + b, 0)).toBe(0);
    }
  });
  it('Garde Contre: the chien ends up in the defence pile', () => {
    const s = bidUp(okDeal(), 'garde_contre');
    const chien = s.chien;
    const end = playOut(apply(s, legalActions(s)[0]));
    const piles = finalPiles(end);
    for (const c of chien) {
      expect(piles.defense).toContain(c);
      expect(piles.taker).not.toContain(c);
    }
  });
  it('Garde Sans: the chien ends up in the taker pile; Garde: the écart does', () => {
    const gs = bidUp(okDeal(), 'garde_sans');
    const e1 = playOut(apply(gs, legalActions(gs)[0]));
    for (const c of gs.chien) expect(finalPiles(e1).taker).toContain(c);
    const g = bidUp(okDeal(), 'garde');
    const afterEcart = apply(g, legalActions(g)[0]);
    const e2 = playOut(apply(afterEcart, legalActions(afterEcart)[0]));
    for (const c of e2.ecart) expect(finalPiles(e2).taker).toContain(c);
  });
});

describe('last-trick rules', () => {
  /** Play phase, 17 dummy tricks won by `winner17`, last trick in progress with one card per seat. */
  function lastTrick(opts: {
    chelemAnnounced: boolean;
    taker: number;
    last: { seat: number; card: string }[];
    winner17: number;
    petitInTrick17?: boolean;
  }): GameState {
    const base = bidUp(okDeal(0), 'garde_sans');
    const tricks = Array.from({ length: 17 }, (_, i) => ({
      leader: 1,
      cards: i === 16 && opts.petitInTrick17
        ? [{ seat: 0, card: 'T01' }, { seat: 1, card: 'T05' }, { seat: 2, card: 'T06' }, { seat: 3, card: 'T07' }]
        : [],
      winner: opts.winner17,
    }));
    const hands = [[], [], [], []] as string[][];
    for (const p of opts.last) hands[p.seat] = [p.card];
    return {
      ...base,
      taker: opts.taker,
      contract: 'garde_sans',
      chelemAnnounced: opts.chelemAnnounced,
      hands,
      tricks: [...tricks, { leader: opts.last[0].seat, cards: [], winner: null }],
      turn: opts.last[0].seat,
      phase: 'play',
      poigneeDecided: [true, true, true, true],
    };
  }
  const finish = (s: GameState, last: { seat: number; card: string }[]) => last.reduce((st, p) => apply(st, { type: 'play', seat: p.seat, card: p.card }), s);

  it('Petit au bout by the defence when a defender wins the last trick with it', () => {
    const last = [{ seat: 1, card: 'T01' }, { seat: 2, card: 'T09' }, { seat: 3, card: 'T10' }, { seat: 0, card: 'T02' }];
    const s = lastTrick({ chelemAnnounced: false, taker: 0, last, winner17: 0 });
    const end = finish(s, last);
    expect(end.phase).toBe('done');
    const line = end.score!.lines.find((l) => l.rule === 'regle.petit-au-bout');
    expect(line?.value).toBe(-10 * 4);
  });
  it('Petit played in the last trick but taker wins it: Petit au bout for the taker', () => {
    const last = [{ seat: 0, card: 'T01' }, { seat: 1, card: 'H02' }, { seat: 2, card: 'H03' }, { seat: 3, card: 'H04' }];
    const s = lastTrick({ chelemAnnounced: false, taker: 0, last, winner17: 0 });
    const end = finish(s, last);
    expect(end.score!.lines.find((l) => l.rule === 'regle.petit-au-bout')?.value).toBe(40);
  });
  it('no Petit au bout when the Petit is not in the last trick', () => {
    const last = [{ seat: 1, card: 'H02' }, { seat: 2, card: 'H03' }, { seat: 3, card: 'H04' }, { seat: 0, card: 'H05' }];
    const end = finish(lastTrick({ chelemAnnounced: false, taker: 0, last, winner17: 1 }), last);
    expect(end.score!.lines.some((l) => l.rule === 'regle.petit-au-bout')).toBe(false);
  });
  it('announced chelem, taker plays Excuse last: Excuse wins, Petit au bout is judged on trick 17', () => {
    const last = [{ seat: 0, card: 'EX' }, { seat: 1, card: 'T10' }, { seat: 2, card: 'T11' }, { seat: 3, card: 'T12' }];
    const s = lastTrick({ chelemAnnounced: true, taker: 0, last, winner17: 0, petitInTrick17: true });
    const end = finish(s, last);
    expect(end.tricks[17].winner).toBe(0);
    expect(end.score!.lines.find((l) => l.rule === 'regle.petit-au-bout')?.value).toBe(40);
    expect(end.score!.lines.find((l) => l.rule === 'regle.chelem')?.value).toBe(400);
  });
  it('chelem by the defence when the taker wins nothing', () => {
    const last = [{ seat: 1, card: 'H06' }, { seat: 2, card: 'H03' }, { seat: 3, card: 'H04' }, { seat: 0, card: 'H01' }];
    const end = finish(lastTrick({ chelemAnnounced: false, taker: 0, last, winner17: 1 }), last);
    expect(end.tricks.filter((t) => t.winner === 0).length).toBe(0);
    const chelemLines = end.score!.lines.filter((l) => l.rule === 'regle.chelem');
    expect(chelemLines.map((l) => l.value)).toEqual([-200]);
  });
  it('unannounced chelem in progress, taker plays Excuse last: Excuse wins, stays with taker, +200', () => {
    const last = [{ seat: 0, card: 'EX' }, { seat: 1, card: 'T10' }, { seat: 2, card: 'T11' }, { seat: 3, card: 'T12' }];
    const end = finish(lastTrick({ chelemAnnounced: false, taker: 0, last, winner17: 0, petitInTrick17: true }), last);
    expect(end.tricks[17].winner).toBe(0);
    expect(finalPiles(end).taker).toContain('EX');
    expect(end.score!.lines.find((l) => l.rule === 'regle.petit-au-bout')?.value).toBe(40);
    expect(end.score!.lines.filter((l) => l.rule === 'regle.chelem').map((l) => l.value)).toEqual([200]);
  });
  it('announced chelem that fails: -200', () => {
    const last = [{ seat: 1, card: 'H06' }, { seat: 2, card: 'H03' }, { seat: 3, card: 'H04' }, { seat: 0, card: 'H01' }];
    const end = finish(lastTrick({ chelemAnnounced: true, taker: 0, last, winner17: 0 }), last);
    expect(end.score!.lines.filter((l) => l.rule === 'regle.chelem').map((l) => l.value)).toEqual([-200]);
  });
});
