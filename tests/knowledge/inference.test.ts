import { describe, expect, it } from 'vitest';
import { ALL_CARDS, isTrump } from '../../src/engine/cards';
import type { Played } from '../../src/engine/legality';
import { infer } from '../../src/knowledge/inference';
import type { InfoSet } from '../../src/knowledge/infoset';
import { infoSet } from '../../src/knowledge/infoset';
import { playDeal } from './helpers';

function base(over: Partial<InfoSet> = {}): InfoSet {
  return {
    seat: 0, dealer: 3, hand: [], contract: 'garde_sans', taker: 1, bids: [], chienSeen: [], myEcart: [],
    shownEcartTrumps: [], poignees: [], chelemAnnounced: false, tricks: [], phase: 'play', ...over,
  };
}
const trick = (leader: number, cards: Played[], winner: number | null = null) => ({ leader, cards, winner });

describe('infer', () => {
  it('discarding a non-trump on a suit lead: void in suit and trumps', () => {
    const inf = infer(base({ tricks: [trick(0, [{ seat: 0, card: 'H05' }, { seat: 1, card: 'S03' }], null)] }));
    expect(inf.voids[1]).toEqual(new Set(['H', 'T']));
    expect(inf.voids[0].size).toBe(0);
  });

  it('cutting a suit lead: void in suit only', () => {
    const inf = infer(base({ tricks: [trick(0, [{ seat: 0, card: 'H05' }, { seat: 1, card: 'T09' }])] }));
    expect(inf.voids[1]).toEqual(new Set(['H']));
  });

  it('non-trump on a trump lead: void in trumps', () => {
    const inf = infer(base({ tricks: [trick(0, [{ seat: 0, card: 'T10' }, { seat: 1, card: 'C02' }])] }));
    expect(inf.voids[1]).toEqual(new Set(['T']));
  });

  it('Excuse reveals nothing, and an Excuse lead does not set the suit', () => {
    const inf = infer(base({ tricks: [trick(0, [{ seat: 0, card: 'EX' }, { seat: 1, card: 'H05' }, { seat: 2, card: 'H02' }, { seat: 3, card: 'EX' }])] }));
    expect(inf.voids[1].size).toBe(0);
    expect(inf.voids[2].size).toBe(0);
    expect(inf.voids[3].size).toBe(0);
  });

  it('undertrumping T06 under T15 sets trumpCeiling 15 (min over occurrences)', () => {
    const t1 = trick(0, [{ seat: 0, card: 'H05' }, { seat: 1, card: 'T15' }, { seat: 2, card: 'T06' }], null);
    const t2 = trick(0, [{ seat: 0, card: 'T20' }, { seat: 2, card: 'T03' }], null);
    expect(infer(base({ tricks: [t1] })).trumpCeiling).toEqual({ 0: null, 1: null, 2: 15, 3: null });
    expect(infer(base({ tricks: [t1, t2] })).trumpCeiling[2]).toBe(15);
  });

  it('trumpsOut = 21 - own trumps - played trumps - seen chien/écart trumps', () => {
    const hand = ['T21', 'T10', 'H03'];
    const info = base({
      hand,
      chienSeen: ['T02', 'C01'],
      shownEcartTrumps: ['T04'],
      tricks: [trick(0, [{ seat: 0, card: 'T21' }, { seat: 1, card: 'T07' }, { seat: 2, card: 'T08' }, { seat: 3, card: 'EX' }], 0)],
    });
    const inf = infer(info);
    expect(inf.trumpsOut).toBe(21 - 5); // distinct known: own T10 T21 (T21 also played), played T07 T08, écart T04; chien T02 is the taker's, still out
    expect(inf.unseen).not.toContain('EX');
    expect(inf.unseen).not.toContain('T10');
  });

  it('unseen excludes hand, played, écart, shown écart trumps (and the chien for the taker)', () => {
    const spec = { hand: ['H01'], chienSeen: ['H02'], myEcart: ['H03'], shownEcartTrumps: ['T05'], tricks: [trick(0, [{ seat: 0, card: 'H04' }])] };
    const inf = infer(base({ ...spec, seat: 0, taker: 0 }));
    expect(inf.unseen).toHaveLength(78 - 5);
    expect(ALL_CARDS.length).toBe(78);
  });

  it('kingsOut and oudlersOut', () => {
    const inf = infer(base({ hand: ['H14', 'T21'], tricks: [trick(0, [{ seat: 0, card: 'S14' }])] }));
    expect(inf.kingsOut.sort()).toEqual(['C14', 'D14']);
    expect(inf.oudlersOut.sort()).toEqual(['EX', 'T01']);
  });

  it('knownHolders lists other seats poignée cards still unplayed; own excluded', () => {
    const inf = infer(base({
      seat: 0,
      poignees: [{ seat: 2, cards: ['T01', 'T02', 'T03'], size: 'simple' }, { seat: 0, cards: ['T05'], size: 'simple' }],
      tricks: [trick(0, [{ seat: 2, card: 'T02' }])],
    }));
    expect(inf.knownHolders).toEqual({ T01: 2, T03: 2 });
  });

  it('pointsWon from completed tricks only', () => {
    const inf = infer(base({
      taker: 1,
      tricks: [
        trick(0, [{ seat: 0, card: 'H14' }, { seat: 1, card: 'H13' }, { seat: 2, card: 'H02' }, { seat: 3, card: 'H03' }], 0),
        trick(0, [{ seat: 0, card: 'S14' }, { seat: 1, card: 'T02' }], null),
      ],
    }));
    expect(inf.pointsWon).toEqual({ taker: 0, defense: 4.5 + 3.5 + 0.5 + 0.5 });
  });

  it('real deal: all-seat inference is consistent with actual hands', () => {
    const s = playDeal('garde_sans', 30, 5);
    for (const seat of [0, 1, 2, 3]) {
      const inf = infer(infoSet(s, seat));
      for (const o of [0, 1, 2, 3]) {
        for (const v of inf.voids[o]) {
          expect(s.hands[o].some((c) => (v === 'T' ? isTrump(c) : c[0] === v))).toBe(false);
        }
        const ceil = inf.trumpCeiling[o];
        if (ceil !== null) expect(s.hands[o].filter(isTrump).every((c) => parseInt(c.slice(1), 10) <= ceil)).toBe(true);
      }
      // every actually-held card of other seats is in unseen (or known)
      const unseen = new Set(inf.unseen);
      for (const o of [0, 1, 2, 3]) if (o !== seat) for (const c of s.hands[o]) expect(unseen.has(c)).toBe(true);
    }
  });

  it('Excuse played by a defender on a trick won by the taker stays with the defence, 0.5 to the taker', () => {
    const inf = infer(base({
      taker: 1,
      tricks: [trick(0, [{ seat: 0, card: 'H02' }, { seat: 1, card: 'H13' }, { seat: 2, card: 'EX' }, { seat: 3, card: 'H03' }], 1)],
    }));
    expect(inf.pointsWon).toEqual({ taker: 0.5 + 3.5 + 0.5 + 0.5, defense: 4.5 - 0.5 });
  });

  it('Excuse on the last trick goes to the winner, unless a chelem is in progress', () => {
    const filler = Array.from({ length: 17 }, () => trick(0, [], 1));
    const last = trick(0, [{ seat: 0, card: 'EX' }, { seat: 1, card: 'H02' }], 1);
    const none = infer(base({ taker: 1, tricks: [...filler, last] }));
    expect(none.pointsWon).toEqual({ taker: 5, defense: 0 });
    const lastDef = trick(0, [{ seat: 0, card: 'EX' }, { seat: 1, card: 'H02' }], 2);
    const plain = infer(base({ taker: 1, tricks: [...Array.from({ length: 17 }, () => trick(0, [], 2)), lastDef] }));
    expect(plain.pointsWon).toEqual({ taker: 0, defense: 5 });
    const chelem = infer(base({ taker: 1, chelemAnnounced: true, tricks: [...filler, last] }));
    expect(chelem.pointsWon).toEqual({ taker: 0.5, defense: 4.5 });
  });

  it('defender view: kept chien king/trump are the taker\'s, still out and counted', () => {
    const info = base({
      seat: 0, taker: 1, contract: 'garde',
      chienSeen: ['H14', 'T09', 'D05', 'T12', 'EX', 'C03'],
      shownEcartTrumps: ['T12'],
      tricks: [trick(0, [{ seat: 0, card: 'S02' }, { seat: 1, card: 'EX' }])],
    });
    const inf = infer(info);
    expect(inf.knownHolders).toEqual({ H14: 1, T09: 1 });
    expect(inf.kingsOut).toContain('H14');
    expect(inf.unseen).toContain('T09');
    expect(inf.unseen).not.toContain('T12');
    // A small chien card may be in the taker's hand or in his écart: still possibly in play, holder unknown.
    expect(inf.unseen).toContain('D05');
    expect(inf.unseen).toContain('C03');
    expect(inf.trumpsOut).toBe(21 - 1); // all but the shown écart trump T12
    expect(inf.oudlersOut).not.toContain('EX'); // played
    // taker's own view: they are in hand, not in knownHolders
    expect(infer({ ...info, seat: 1, hand: ['H14', 'T09'] }).knownHolders).toEqual({});
  });
});
