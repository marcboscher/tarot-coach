import { describe, expect, it } from 'vitest';
import type { CardId } from '../../src/engine/cards';
import { HEURISTICS, type PlayCtx, scoreCard } from '../../src/strategy/heuristics';
import { GENERAL_HEURISTICS, TAKER_HEURISTICS } from '../../src/strategy/heuristics/all';
import { buildCtx } from './helpers';

const ALL = [...TAKER_HEURISTICS, ...GENERAL_HEURISTICS];

function ranked(ctx: PlayCtx) {
  return ctx.legal
    .map((card) => ({ card, ...scoreCard(ctx, card, ALL) }))
    .sort((a, b) => b.score - a.score);
}
const best = (ctx: PlayCtx) => ranked(ctx)[0];
const reasonIds = (ctx: PlayCtx, card: CardId) => scoreCard(ctx, card, ALL).reasons.map((r) => r.id);
const reasonOf = (ctx: PlayCtx, card: CardId, id: string) => scoreCard(ctx, card, ALL).reasons.find((r) => r.id === id);

describe('registry', () => {
  it('ids are KB ids; all.ts registers both lists', () => {
    for (const h of ALL) expect(h.id).toMatch(/^(TKR|GEN|MIS)-\d{2}$/);
    for (const h of ALL) expect(HEURISTICS).toContain(h);
  });
});

describe('brief situations', () => {
  it('unprotected Petit, void in the led suit, last to play → ruff with the Petit (TKR-14)', () => {
    const ctx = buildCtx({
      hand: ['T01', 'T07', 'T12', 'H03', 'H08', 'D04', 'D09', 'C05'],
      trick: [{ seat: 1, card: 'S05' }, { seat: 2, card: 'S09' }, { seat: 3, card: 'S11' }],
      emptyTricks: 3,
    });
    expect(ctx.legal).toEqual(['T01', 'T07', 'T12']);
    const top = best(ctx);
    expect(top.card).toBe('T01');
    expect(top.reasons.map((r) => r.id)).toContain('TKR-14');
    expect(reasonOf(ctx, 'T01', 'TKR-14')!.text).toMatch(/Petit/);
  });

  it('last to play after a defender ruffed (H02, H05, T10): smallest winning trump T12', () => {
    const ctx = buildCtx({
      hand: ['T12', 'T15', 'T21', 'S03', 'S07', 'D02', 'C04'],
      trick: [{ seat: 1, card: 'H02' }, { seat: 2, card: 'H05' }, { seat: 3, card: 'T10' }],
      emptyTricks: 5,
    });
    expect(ctx.legal).toEqual(['T12', 'T15', 'T21']);
    expect(best(ctx).card).toBe('T12');
    expect(reasonOf(ctx, 'T12', 'GEN-05')!.text).toContain("12 d'atout");
  });

  it('Excuse held at trick 16 → the Excuse outscores every other card (MIS-05)', () => {
    const ctx = buildCtx({ hand: ['EX', 'H05', 'S07'], emptyTricks: 15 });
    expect(ctx.trickNo).toBe(16);
    const r = ranked(ctx);
    expect(r[0].card).toBe('EX');
    expect(r[0].score).toBeGreaterThan(r[1].score);
    expect(reasonIds(ctx, 'EX')).toContain('MIS-05');
  });

  it('MIS-05 is only a nudge with 3 cards left: a cheap winning trump still wins the trick; at trick 17 the Excuse goes', () => {
    const spec = {
      seat: 2, taker: 0,
      trick: [{ seat: 3, card: 'H04' }, { seat: 0, card: 'H12' }, { seat: 1, card: 'H09' }],
    };
    const t16 = buildCtx({ ...spec, hand: ['EX', 'T05', 'T09'], emptyTricks: 15 });
    expect(best(t16).card).toBe('T05');
    expect(reasonOf(t16, 'EX', 'MIS-05')!.weight).toBeLessThanOrEqual(8);
    const t17 = buildCtx({ ...spec, hand: ['EX', 'T05'], emptyTricks: 16 });
    expect(best(t17).card).toBe('EX');
    expect(reasonOf(t17, 'EX', 'MIS-05')!.weight).toBeGreaterThanOrEqual(30);
  });
});

describe('Petit (TKR-13, TKR-14, MIS-06)', () => {
  it('does not ruff with the Petit when a later defender has shown a void in the suit', () => {
    // Seat 1 (plays after me) trumped a Pique lead earlier: void in Pique, may hold trumps.
    const ctx = buildCtx({
      hand: ['T01', 'T07', 'T12', 'H03', 'H08', 'D04', 'D09'],
      completed: [[{ seat: 0, card: 'S01' }, { seat: 1, card: 'T03' }, { seat: 2, card: 'S06' }, { seat: 3, card: 'S08' }]],
      emptyTricks: 2,
      trick: [{ seat: 2, card: 'S05' }, { seat: 3, card: 'S09' }],
    });
    const r = reasonOf(ctx, 'T01', 'TKR-14')!;
    expect(r.weight).toBeLessThan(0);
    expect(r.text).toMatch(/droite/);
    expect(best(ctx).card).not.toBe('T01');
  });

  it('never leads the Petit while defenders hold trumps', () => {
    const ctx = buildCtx({ hand: ['T01', 'T07', 'H03', 'H08', 'D04'], emptyTricks: 4 });
    expect(reasonOf(ctx, 'T01', 'TKR-14')!.weight).toBeLessThanOrEqual(-30);
  });

  it('no trump left in defence late in the deal: keep the Petit for the last trick (TKR-13)', () => {
    const outside = ['T02', 'T03', 'T04', 'T05', 'T06', 'T07', 'T08', 'T09', 'T10', 'T11', 'T12', 'T13', 'T14', 'T15', 'T16', 'T17'];
    const completed = [0, 1, 2, 3].map((i) => outside.slice(i * 4, i * 4 + 4).map((card, j) => ({ seat: j, card })));
    const ctx = buildCtx({ hand: ['T01', 'T21', 'H14', 'H13'], completed, emptyTricks: 10, contract: 'garde', myEcart: [], chienSeen: ['T18', 'T19', 'T20', 'EX', 'S01', 'S02'] });
    expect(ctx.inf.trumpsOut).toBe(0);
    const r = reasonOf(ctx, 'T01', 'TKR-13')!;
    expect(r.weight).toBeLessThan(0);
    expect(r.text).toMatch(/dernier pli/);
  });
});

describe('trump leads (TKR-01, TKR-05, TKR-07, GEN-10)', () => {
  it('few trumps and side losers → does not draw trumps (TKR-05), plays the long suit (TKR-03)', () => {
    const ctx = buildCtx({ hand: ['T20', 'T15', 'T08', 'T04', 'H14', 'H11', 'H07', 'H05', 'H03', 'D06', 'C08'], emptyTricks: 2 });
    expect(reasonOf(ctx, 'T15', 'TKR-05')!.weight).toBeLessThan(0);
    expect(['H14', 'H11', 'H07', 'H05', 'H03']).toContain(best(ctx).card);
    expect(reasonOf(ctx, 'H05', 'TKR-03')!.text).toMatch(/Cœur/);
  });

  it('closing: master trumps ≥ trumps out and every side card master → draw with the masters (GEN-10)', () => {
    // Played: every trump except T19, T20, T21 (mine) and T18 (out). The Roi de Pique is master by nature.
    const played = ['T01', 'T02', 'T03', 'T04', 'T05', 'T06', 'T07', 'T08', 'T09', 'T10', 'T11', 'T12', 'T13', 'T14', 'T15', 'T16', 'T17', 'EX', 'H02', 'H03'];
    const completed = [0, 1, 2, 3, 4].map((i) => played.slice(i * 4, i * 4 + 4).map((card, j) => ({ seat: j, card })));
    const ctx = buildCtx({ hand: ['T21', 'T20', 'T19', 'S14'], completed, emptyTricks: 9 });
    expect(ctx.inf.trumpsOut).toBe(1);
    const top = best(ctx);
    expect(['T21', 'T20', 'T19']).toContain(top.card);
    expect(top.reasons.map((r) => r.id)).toContain('GEN-10');
  });
});

describe('general play (GEN-01, GEN-05)', () => {
  it('last seat, cannot win: discards the least valuable card', () => {
    const taker = buildCtx({
      hand: ['H14', 'H02', 'H09'],
      trick: [{ seat: 1, card: 'T05' }, { seat: 2, card: 'T07' }, { seat: 3, card: 'T09' }],
      emptyTricks: 6,
    });
    expect(best(taker).card).toBe('H02');
    expect(reasonOf(taker, 'H14', 'GEN-05')!.weight).toBeLessThan(0);
  });

  it('does not lead a King into a defender who has shown a void in that suit (GEN-01)', () => {
    const ctx = buildCtx({
      hand: ['S14', 'S03', 'T15', 'T18', 'H05'],
      completed: [[{ seat: 0, card: 'S01' }, { seat: 1, card: 'T02' }, { seat: 2, card: 'S06' }, { seat: 3, card: 'S08' }]],
      emptyTricks: 4,
    });
    const r = reasonOf(ctx, 'S14', 'GEN-01')!;
    expect(r.weight).toBeLessThan(0);
    expect(r.text).toMatch(/Roi de Pique/);
    expect(r.text).toMatch(/droite/);
  });
});

describe('Excuse (TKR-12, TKR-18)', () => {
  it('taker cannot win the trick and would lose a point card → Excuse (TKR-12)', () => {
    const ctx = buildCtx({
      hand: ['EX', 'H13', 'H11', 'T03', 'T06', 'S04'],
      trick: [{ seat: 2, card: 'H14' }, { seat: 3, card: 'H04' }],
      emptyTricks: 2,
    });
    expect(best(ctx).card).toBe('EX');
    expect(reasonIds(ctx, 'EX')).toContain('TKR-12');
  });

  it('announced chelem: keeps the Excuse for the last trick (TKR-18), no MIS-05', () => {
    const ctx = buildCtx({ hand: ['EX', 'T21', 'S14'], emptyTricks: 15, chelemAnnounced: true });
    expect(reasonOf(ctx, 'EX', 'TKR-18')!.weight).toBeLessThan(0);
    expect(reasonIds(ctx, 'EX')).not.toContain('MIS-05');
    expect(best(ctx).card).not.toBe('EX');
  });
});

// A Garde taker at trick 1: 10 trumps, a Roi in every suit; the chien showed the 3 d'atout.
const STRONG_HAND = ['T21', 'T20', 'T19', 'T18', 'T16', 'T14', 'T12', 'T10', 'T08', 'T05', 'S14', 'S13', 'S05', 'H14', 'H06', 'D14', 'D03', 'C14'];
const STRONG_CHIEN = ['T03', 'S02', 'H02', 'D02', 'C02', 'C03'];
const TRUMP_PLAN_IDS = ['TKR-01', 'TKR-04', 'TKR-05', 'TKR-06', 'TKR-07', 'TKR-15', 'GEN-10'];

describe('trump control is judged per defender (review fix 1-2)', () => {
  it('10 trumps against 10 in defence (~4 each), all suits held: draw trumps (TKR-01), no TKR-05', () => {
    const ctx = buildCtx({ hand: STRONG_HAND, chienSeen: STRONG_CHIEN, myEcart: ['S02', 'H02', 'D02', 'C02', 'C03', 'S01'] });
    expect(isTrumpLeadBest(ctx)).toBe(true);
    const r = reasonOf(ctx, 'T14', 'TKR-01')!;
    expect(r.weight).toBeGreaterThan(0);
    expect(r.text).toContain('la défense a encore 10 atouts');
    expect(r.text).toContain('environ 4 par défenseur');
    for (const c of ctx.legal) expect(reasonIds(ctx, c)).not.toContain('TKR-05');
  });

  it('trump-plan heuristics never disagree in sign on the same card', () => {
    const situations = [
      buildCtx({ hand: STRONG_HAND, chienSeen: STRONG_CHIEN }),
      buildCtx({ hand: STRONG_HAND, chienSeen: STRONG_CHIEN, poignees: [{ seat: 0, cards: STRONG_HAND.slice(0, 10), size: 'simple' }] }),
      buildCtx({ hand: ['T21', 'T19', 'T17', 'T15', 'T13', 'T11', 'T09', 'T07', 'T04', 'T02', 'S14', 'S08', 'H14', 'H05', 'D12', 'D04', 'C14', 'C06'], poignees: [{ seat: 0, cards: ['T21', 'T19', 'T17', 'T15', 'T13', 'T11', 'T09', 'T07', 'T04', 'T02'], size: 'simple' }] }),
      buildCtx({ hand: ['T20', 'T15', 'T08', 'T04', 'H14', 'H11', 'H07', 'H05', 'H03', 'D06', 'C08'], emptyTricks: 2 }),
      buildCtx({ hand: ['T21', 'T20', 'T19', 'T12', 'T10', 'T08', 'T06', 'T02', 'S14', 'S07', 'H13', 'H04', 'D14', 'C14'], emptyTricks: 4 }),
    ];
    for (const ctx of situations) {
      for (const c of ctx.legal) {
        const signs = scoreCard(ctx, c, ALL).reasons.filter((r) => TRUMP_PLAN_IDS.includes(r.id)).map((r) => Math.sign(r.weight));
        expect(new Set(signs).size, `${c}: ${reasonIds(ctx, c).join(',')}`).toBeLessThanOrEqual(1);
      }
    }
  });

  it('a 9-trump hand with the 21-20-19 does not call its Petit unprotected; prefers a sure T19 when second', () => {
    const ctx = buildCtx({
      hand: ['T21', 'T20', 'T19', 'T15', 'T12', 'T09', 'T07', 'T04', 'T01', 'H14', 'H05', 'D13', 'D06', 'C04'],
      trick: [{ seat: 3, card: 'S05' }],
      emptyTricks: 4, emptyWinner: 3,
    });
    expect(ctx.seatPosition).toBe(1);
    const r = reasonOf(ctx, 'T01', 'TKR-14')!;
    expect(r.weight).toBeLessThan(0);
    expect(r.text).not.toMatch(/peu protégé/);
    expect(best(ctx).card).toBe('T19');
  });

  it('a threatened Petit is not pushed to ruff when players behind may still over-ruff', () => {
    const ctx = buildCtx({
      hand: ['T01', 'T07', 'T12', 'H03', 'H08', 'D04', 'D09'],
      trick: [{ seat: 2, card: 'S05' }, { seat: 3, card: 'S09' }],
      emptyTricks: 3,
    });
    expect(reasonOf(ctx, 'T01', 'TKR-14')!.weight).toBeLessThan(0);
    expect(best(ctx).card).not.toBe('T01');
  });

  it('MIS-06 is reachable: protected Petit in the endgame, sure ruff → cash it', () => {
    const ctx = buildCtx({
      hand: ['T01', 'T16', 'T18', 'T19', 'T20'],
      completed: [[{ seat: 0, card: 'T02' }, { seat: 1, card: 'T03' }, { seat: 2, card: 'T04' }, { seat: 3, card: 'T05' }],
        [{ seat: 0, card: 'T06' }, { seat: 1, card: 'T07' }, { seat: 2, card: 'T08' }, { seat: 3, card: 'T09' }]],
      emptyTricks: 11,
      trick: [{ seat: 1, card: 'S05' }, { seat: 2, card: 'S09' }, { seat: 3, card: 'S11' }],
    });
    expect(ctx.trickNo).toBe(14);
    expect(reasonOf(ctx, 'T01', 'MIS-06')!.weight).toBeGreaterThan(0);
    expect(best(ctx).card).toBe('T01');
  });
});

describe('Garde Sans: counts never include trumps that can only be in the chien (review fix 4)', () => {
  const allVoid = [{ seat: 0, card: 'T02' }, { seat: 1, card: 'S02' }, { seat: 2, card: 'S03' }, { seat: 3, card: 'S04' }];

  it('every defender proven void in trumps: the Petit is safe (TKR-13), and leading it is not called a loss', () => {
    const ctx = buildCtx({ contract: 'garde_sans', hand: ['T01', 'T21', 'H14', 'H13'], completed: [allVoid], emptyTricks: 13 });
    expect(ctx.inf.trumpsOut).toBeGreaterThan(0); // unseen chien trumps
    expect(reasonOf(ctx, 'T01', 'TKR-14')).toBeUndefined();
    expect(reasonOf(ctx, 'T01', 'TKR-13')!.text).toContain("La défense n'a plus d'atout");
  });

  it('chien unseen: trump counts are stated as a maximum', () => {
    const ctx = buildCtx({ contract: 'garde_sans', hand: ['T01', 'T07', 'H03', 'H08', 'D04'], emptyTricks: 4 });
    const r = reasonOf(ctx, 'T01', 'TKR-14')!;
    expect(r.weight).toBeLessThan(0);
    expect(r.text).toMatch(/au plus \d+ atouts \(d'autres sont peut-être au chien\)/);
  });
});

describe('TKR-08 entries (review fix 6)', () => {
  it('a singleton Roi is an entry; a singleton Dame is not', () => {
    const ctx = buildCtx({ hand: ['T10', 'T08', 'S14', 'D13', 'H07', 'H05', 'H04', 'C03'], emptyTricks: 1 });
    expect(reasonOf(ctx, 'S14', 'TKR-08')!.text).toContain('Roi de Pique sec');
    expect(reasonOf(ctx, 'D13', 'TKR-08')).toBeUndefined();
  });
});

function isTrumpLeadBest(ctx: PlayCtx): boolean {
  return best(ctx).card.startsWith('T');
}
