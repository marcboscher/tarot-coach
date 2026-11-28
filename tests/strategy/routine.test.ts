import { describe, expect, it } from 'vitest';
import type { CardId } from '../../src/engine/cards';
import { HEURISTICS, type PlayCtx, scoreCard } from '../../src/strategy/heuristics';
import '../../src/strategy/heuristics/all';
import { buildCtx } from './helpers';

// Routine card-play situations (Task 23 coverage): following low, winning cheaply, discards, purging losers,
// leads when every suit is discouraged. Seats: I am seat 0; play passes to (s + 1) % 4.

function ranked(ctx: PlayCtx) {
  return ctx.legal.map((card) => ({ card, ...scoreCard(ctx, card) })).sort((a, b) => b.score - a.score);
}
const best = (ctx: PlayCtx) => ranked(ctx)[0];
const reasonOf = (ctx: PlayCtx, card: CardId, id: string) => scoreCard(ctx, card).reasons.find((r) => r.id === id);

/** Partner 3 leads, the taker (1) plays after me: I follow low. */
const followUnderPartner = () => buildCtx({ seat: 0, taker: 1, emptyTricks: 4, hand: ['S10', 'S07', 'S02', 'H07', 'D08', 'C05', 'T06'], trick: [{ seat: 3, card: 'S12' }] });
/** Partner 3 leads the 2 de Pique; all my Piques beat it and the taker plays after me. */
const overPartner = () => buildCtx({ seat: 0, taker: 1, emptyTricks: 4, hand: ['S10', 'S08', 'S07', 'H07', 'D08', 'C05', 'T06'], trick: [{ seat: 3, card: 'S02' }] });
/** The taker (1) led a trump, partner 2 won it with the 20, partner 3 followed: I play under. */
const pisserUnderPartner = () => buildCtx({ seat: 0, taker: 1, emptyTricks: 6, hand: ['T03', 'T09', 'H05', 'C04'], trick: [{ seat: 1, card: 'T07' }, { seat: 2, card: 'T20' }, { seat: 3, card: 'T05' }] });
/** The taker (1) led the 2 d'atout, partners played the 5 and the 7: I must go over my partner. */
const overPartnerTrump = () => buildCtx({ seat: 0, taker: 1, emptyTricks: 6, hand: ['T20', 'T14', 'T11', 'H05'], trick: [{ seat: 1, card: 'T02' }, { seat: 2, card: 'T05' }, { seat: 3, card: 'T07' }] });
/** Trick 9: partner 3 leads the Roi de Pique, I am void and must ruff in front of the taker (1). */
const lateForcedRuff = () => buildCtx({ seat: 0, taker: 1, emptyTricks: 8, hand: ['T04', 'T11', 'T17', 'H05', 'D07'], trick: [{ seat: 3, card: 'S14' }] });
/** The taker leads the 5 de Cœur; my Cœurs all beat it; partners play after me. */
const allMineWin = () => buildCtx({ seat: 0, taker: 3, emptyTricks: 4, hand: ['H09', 'H07', 'S05', 'D04', 'T06'], trick: [{ seat: 3, card: 'H05' }] });
/** Taker, a defender leads Carreau, I must ruff and a defender plays after me: ruff small on a 1-point trick. */
const cheapRuff = () => buildCtx({ hand: ['T18', 'T16', 'T06', 'T02', 'H11', 'H09', 'C13', 'C08'], trick: [{ seat: 2, card: 'D04' }, { seat: 3, card: 'D03' }], emptyTricks: 7 });
/** Taker with 4 trumps, no long suit, side losers: purge the shortest suit. */
const purge = () => buildCtx({ hand: ['T18', 'T06', 'T04', 'T02', 'H11', 'H09', 'H08', 'C08', 'C07', 'C06', 'D05'], emptyTricks: 7 });
/** Same, but the defender on my right has shown no Carreau and no trump: he would unload his points on a Carreau. */
const purgeIntoDiscarder = () => buildCtx({
  hand: ['T18', 'T06', 'T04', 'T02', 'H11', 'H09', 'H08', 'C08', 'C07', 'C06', 'D05'], emptyTricks: 5,
  completed: [
    [{ seat: 0, card: 'T10' }, { seat: 1, card: 'S02' }, { seat: 2, card: 'T11' }, { seat: 3, card: 'T12' }],
    [{ seat: 0, card: 'D03' }, { seat: 1, card: 'S04' }, { seat: 2, card: 'D07' }, { seat: 3, card: 'D08' }],
  ],
});
/** The taker (1) discarded on a trump lead: he has no trump left. I hold trumps and side cards. */
const takerOutOfTrumps = () => buildCtx({
  seat: 0, taker: 1, emptyTricks: 6,
  completed: [[{ seat: 2, card: 'T05' }, { seat: 3, card: 'T06' }, { seat: 0, card: 'T07' }, { seat: 1, card: 'H02' }]],
  hand: ['T12', 'T09', 'S08', 'S03', 'D06', 'C05'],
});
/** Same, and the taker also showed a Pique void: lead Pique, he must discard. */
const takerVoidNoTrump = () => buildCtx({
  seat: 0, taker: 1, emptyTricks: 6,
  completed: [
    [{ seat: 2, card: 'T05' }, { seat: 3, card: 'T06' }, { seat: 0, card: 'T07' }, { seat: 1, card: 'H02' }],
    [{ seat: 2, card: 'S05' }, { seat: 3, card: 'S06' }, { seat: 0, card: 'S07' }, { seat: 1, card: 'H03' }],
  ],
  hand: ['T12', 'S08', 'S03', 'D06', 'C05'],
});
/** Devant (taker 1): Pique was opened by a partner, Carreau and Trèfle are still closed. */
const returnOpened = () => buildCtx({
  seat: 0, taker: 1, emptyTricks: 2,
  completed: [[{ seat: 2, card: 'S09' }, { seat: 3, card: 'S04' }, { seat: 0, card: 'S01' }, { seat: 1, card: 'S06' }]],
  hand: ['S08', 'S03', 'D10', 'D06', 'D04', 'C09', 'C07', 'C02', 'T05', 'T08', 'T13', 'T17', 'T19'],
});
/** The Petit has fallen; every suit lead is discouraged (taker's suits); I lead a small trump. */
const trumpWhenSuitsBad = () => buildCtx({
  seat: 0, taker: 1, emptyTricks: 3,
  completed: [
    [{ seat: 1, card: 'S05' }, { seat: 2, card: 'S02' }, { seat: 3, card: 'T01' }, { seat: 0, card: 'S03' }],
    [{ seat: 1, card: 'H05' }, { seat: 2, card: 'H02' }, { seat: 3, card: 'H03' }, { seat: 0, card: 'H04' }],
  ],
  hand: ['T11', 'T08', 'T06', 'S09', 'S07', 'H10', 'H08'],
});
/** I discard on a trick the taker wins; every suit holds an honour: discard a small card of the longest suit. */
const guardDiscard = () => buildCtx({
  seat: 0, taker: 1, emptyTricks: 3,
  hand: ['S13', 'S09', 'S07', 'S05', 'S04', 'S02', 'C12', 'C10', 'C04', 'C02'],
  trick: [{ seat: 2, card: 'H14' }, { seat: 3, card: 'H04' }],
});

const SITUATIONS: Record<string, () => PlayCtx> = {
  followUnderPartner, overPartner, pisserUnderPartner, overPartnerTrump, lateForcedRuff, allMineWin, cheapRuff, purge,
  purgeIntoDiscarder, takerOutOfTrumps, takerVoidNoTrump, returnOpened, trumpWhenSuitsBad, guardDiscard,
};

describe('following a partner (GEN-06, MIS-13)', () => {
  it('follows low under a partner who leads, with the taker still to play', () => {
    const ctx = followUnderPartner();
    expect(best(ctx).card).toBe('S02');
    expect(reasonOf(ctx, 'S02', 'GEN-06')!.text).toMatch(/joue après vous/);
  });

  it('when every card goes over the partner, plays the smallest', () => {
    expect(best(overPartner()).card).toBe('S07');
    expect(reasonOf(overPartner(), 'S07', 'GEN-06')!.text).toMatch(/au plus juste/);
  });

  it("plays the smallest trump under a partner's winning trump", () => {
    expect(best(pisserUnderPartner()).card).toBe('T03');
    expect(reasonOf(pisserUnderPartner(), 'T03', 'GEN-06')!.weight).toBeGreaterThan(0);
  });

  it("goes over a partner's trump with the smallest one once the taker has played (MIS-13)", () => {
    expect(best(overPartnerTrump()).card).toBe('T11');
    expect(reasonOf(overPartnerTrump(), 'T11', 'MIS-13')!.text).toMatch(/au plus juste/);
  });

  it("late in the deal, a forced ruff of a partner's card in front of the taker uses the smallest trump", () => {
    expect(best(lateForcedRuff()).card).toBe('T04');
    expect(reasonOf(lateForcedRuff(), 'T04', 'MIS-13')!.weight).toBeGreaterThan(0);
  });
});

describe('winning cheaply (GEN-05)', () => {
  it('every card wins after the taker played: the smallest is a sure win', () => {
    const ctx = allMineWin();
    expect(best(ctx).card).toBe('H07');
    expect(reasonOf(ctx, 'H07', 'GEN-05')!.text).toMatch(/à coup sûr/);
  });

  it('a forced ruff of a 1-point trick with a defender behind: the smallest trump', () => {
    const ctx = cheapRuff();
    expect(best(ctx).card).toBe('T02');
    expect(reasonOf(ctx, 'T02', 'GEN-05')!.text).toMatch(/plus petit atout/);
  });
});

describe('losing cheaply (GEN-05)', () => {
  it('discarding on a lost trick, keeps a master card rather than a low card of the same rank', () => {
    // The Roi, Dame, Cavalier, Valet, 10, 9 and 8 de Pique have fallen: my 7 de Pique is master.
    const fallen = ['S14', 'S13', 'S12', 'S11', 'S10', 'S09', 'S08', 'S01'];
    const ctx = buildCtx({
      seat: 0, taker: 1, emptyTricks: 6,
      completed: [fallen.slice(0, 4).map((card, i) => ({ seat: (1 + i) % 4, card })), fallen.slice(4).map((card, i) => ({ seat: (1 + i) % 4, card }))],
      hand: ['S07', 'C07', 'H09'],
      trick: [{ seat: 1, card: 'D10' }, { seat: 2, card: 'D02' }, { seat: 3, card: 'D03' }],
    });
    expect(reasonOf(ctx, 'C07', 'GEN-05')!.weight).toBeGreaterThan(0);
    expect(reasonOf(ctx, 'S07', 'GEN-05')).toBeUndefined();
  });
});

describe('taker leads (TKR-05, GEN-01, GEN-08)', () => {
  it('purges the shortest losing suit before drawing trumps', () => {
    const ctx = purge();
    expect(best(ctx).card).toBe('D05');
    expect(reasonOf(ctx, 'D05', 'TKR-05')!.text).toMatch(/seule carte à Carreau/);
  });

  it('never purges into a defender who has no card of the suit and no trump (he would unload his points)', () => {
    const ctx = purgeIntoDiscarder();
    expect(reasonOf(ctx, 'D05', 'GEN-01')!.weight).toBeLessThan(0);
    expect(reasonOf(ctx, 'D05', 'GEN-01')!.text).toMatch(/ni Carreau ni atout/);
    expect(best(ctx).card).toBe('H08');
  });

  it('the opponents have no trump left: run a trump, each one is a sure trick (GEN-08)', () => {
    const ctx = takerOutOfTrumps();
    expect(reasonOf(ctx, 'T09', 'GEN-08')!.weight).toBeGreaterThan(0);
    expect(best(ctx).card).toBe('T09');
  });
});

describe('defence leads (DEF-23, DEF-22, DEF-16)', () => {
  it('the taker has neither the suit nor a trump: lead it, the trick is the defence\'s', () => {
    const ctx = takerVoidNoTrump();
    expect(best(ctx).card).toBe('S03');
    expect(reasonOf(ctx, 'S03', 'DEF-23')!.text).toMatch(/ni Pique ni atout/);
  });

  it('returns a suit already opened rather than opening a new one', () => {
    const ctx = returnOpened();
    expect(reasonOf(ctx, 'S03', 'DEF-22')!.weight).toBeGreaterThan(0);
    expect(best(ctx).card).toBe('S03');
  });

  it('leads a small trump when the Petit has fallen and every suit lead is discouraged', () => {
    const ctx = trumpWhenSuitsBad();
    expect(best(ctx).card).toBe('T06');
    expect(reasonOf(ctx, 'T06', 'DEF-16')!.text).toMatch(/Le Petit est tombé/);
  });
});

describe('discards (DEF-45)', () => {
  it('every suit guards an honour: a small card from the longest suit', () => {
    const ctx = guardDiscard();
    expect(best(ctx).card).toBe('S02');
    expect(reasonOf(ctx, 'S02', 'DEF-45')!.text).toMatch(/6 cartes à Pique/);
  });
});

describe('sign consistency', () => {
  it('no two heuristics disagree in sign on the same card', () => {
    for (const [name, make] of Object.entries(SITUATIONS)) {
      const ctx = make();
      for (const c of ctx.legal) {
        const rs = scoreCard(ctx, c, HEURISTICS).reasons.filter((r) => r.weight !== 0);
        expect(new Set(rs.map((r) => Math.sign(r.weight))).size, `${name} ${c}: ${rs.map((r) => `${r.id}:${r.weight}`).join(', ')}`).toBeLessThanOrEqual(1);
      }
    }
  });
});
