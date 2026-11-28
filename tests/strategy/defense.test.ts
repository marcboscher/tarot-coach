import { describe, expect, it } from 'vitest';
import type { CardId } from '../../src/engine/cards';
import { HEURISTICS, type PlayCtx, scoreCard } from '../../src/strategy/heuristics';
import { DEFENSE_HEURISTICS, GENERAL_HEURISTICS } from '../../src/strategy/heuristics/all';
import { oppTrumps, oppTrumpsText } from '../../src/strategy/heuristics/util';
import { type CtxSpec, buildCtx } from './helpers';

// Seats: I am seat 0 unless stated. Play passes to (s + 1) % 4.
// Defender seats relative to the taker (KB §0): devant = taker + 3, milieu = taker + 2, fond = taker + 1.

const ALL = [...DEFENSE_HEURISTICS, ...GENERAL_HEURISTICS];

function ranked(ctx: PlayCtx) {
  return ctx.legal
    .map((card) => ({ card, ...scoreCard(ctx, card, ALL) }))
    .sort((a, b) => b.score - a.score);
}
const best = (ctx: PlayCtx) => ranked(ctx)[0];
const score = (ctx: PlayCtx, card: CardId) => scoreCard(ctx, card, ALL).score;
const reasonIds = (ctx: PlayCtx, card: CardId) => scoreCard(ctx, card, ALL).reasons.map((r) => r.id);
const reasonOf = (ctx: PlayCtx, card: CardId, id: string) => scoreCard(ctx, card, ALL).reasons.find((r) => r.id === id);

// ---- Situations (reused by the sign-consistency test) ----

/** Taker (1) led Cœur, partner 2 ruffed with the 19, partner 3 followed; I am last with the Roi. */
const chargeSafe = () => buildCtx({
  seat: 0, taker: 1, emptyTricks: 3,
  hand: ['H14', 'H03', 'EX', 'S05', 'S08', 'D07', 'C04', 'T06'],
  trick: [{ seat: 1, card: 'H07' }, { seat: 2, card: 'T19' }, { seat: 3, card: 'H02' }],
});

/** Partner 2 leads the 10 de Cœur, partner 3 follows, the taker (1) plays after me. */
const chargeUnsafe = () => buildCtx({
  seat: 0, taker: 1, emptyTricks: 2,
  hand: ['H14', 'H03', 'S05', 'S08', 'D07', 'C04', 'T06', 'T11'],
  trick: [{ seat: 2, card: 'H10' }, { seat: 3, card: 'H04' }],
});

/** The 21 has fallen; partner 3 ruffs Trèfle with the 20; I am void in Trèfle with the Petit and 2 trumps; the taker plays after me. */
const petitUnderMaster = () => buildCtx({
  seat: 0, taker: 1, emptyTricks: 2,
  completed: [[{ seat: 1, card: 'S01' }, { seat: 2, card: 'S03' }, { seat: 3, card: 'T21' }, { seat: 0, card: 'S04' }]],
  hand: ['T01', 'T06', 'T09', 'H03', 'H08', 'D04', 'D09', 'S10'],
  trick: [{ seat: 2, card: 'C05' }, { seat: 3, card: 'T20' }],
});

/** Same, but partner 3 ruffed with the 12 while the 21 is still out: the taker behind may over-ruff. */
const petitUnderWeak = () => buildCtx({
  seat: 0, taker: 1, emptyTricks: 3,
  hand: ['T01', 'T06', 'T09', 'H03', 'H08', 'D04', 'D09', 'S10'],
  trick: [{ seat: 2, card: 'C05' }, { seat: 3, card: 'T12' }],
});

/** First lead from fond (seat just after the taker 3), no chien info, Roi de Cœur sec. */
const fondFirstLead = () => buildCtx({
  seat: 0, taker: 3,
  hand: ['H14', 'S10', 'S07', 'S04', 'S02', 'D14', 'D05', 'C08', 'C05', 'C03', 'T02', 'T03', 'T06', 'T08', 'T11', 'T14', 'T17', 'EX'],
});

/** Devant (taker 1), chien with no trump, I hold the 20 and 5 more trumps: chasse au Petit. */
const hunt = () => buildCtx({
  seat: 0, taker: 1,
  chienSeen: ['S01', 'S02', 'H05', 'D03', 'C06', 'C09'],
  hand: ['T20', 'T15', 'T10', 'T07', 'T05', 'T03', 'S08', 'S06', 'H09', 'H04', 'D10', 'D08', 'C07', 'C04', 'C02', 'S11', 'H11', 'D11'],
});

/** Devant, no 19/20/21: trump leads would expose a partner's Petit. */
const noProtection = () => buildCtx({
  seat: 0, taker: 1,
  hand: ['T15', 'T10', 'T07', 'T05', 'S08', 'S06', 'H09', 'H04', 'D10', 'D08', 'C07', 'C04'],
});

/** Partner 3 makes the defence's first trump lead; I hold the Petit and the Excuse. */
const firstTrumpLead = () => buildCtx({
  seat: 0, taker: 1, emptyTricks: 2,
  hand: ['EX', 'T01', 'T04', 'T12', 'S05', 'H07', 'D09', 'C03'],
  trick: [{ seat: 3, card: 'T07' }],
});

/** The taker (1) ruffed Cœur earlier: I lead into his void. */
const voidLead = () => buildCtx({
  seat: 0, taker: 1, emptyTricks: 1,
  completed: [[{ seat: 2, card: 'H05' }, { seat: 3, card: 'H09' }, { seat: 0, card: 'H03' }, { seat: 1, card: 'T04' }]],
  hand: ['H13', 'H08', 'H02', 'S09', 'S04', 'D06', 'C10', 'T09', 'T13'],
});

/** Taker led Pique, partner 2 ruffed with the 10, partner 3 followed; I am last and must over-ruff my partner. */
const forcedOverruff = () => buildCtx({
  seat: 0, taker: 1, emptyTricks: 2,
  hand: ['T13', 'T18', 'T21', 'EX', 'H05', 'D07', 'C04'],
  trick: [{ seat: 1, card: 'S05' }, { seat: 2, card: 'T10' }, { seat: 3, card: 'S08' }],
});

/** Milieu (3) leads a trump; I am devant (taker 1 plays after me). */
const milieuTrump = () => buildCtx({
  seat: 0, taker: 1, emptyTricks: 2,
  hand: ['T03', 'T08', 'T17', 'H05', 'D07', 'C04', 'S09'],
  trick: [{ seat: 3, card: 'T05' }],
});

/** Partner 2 discarded Trèfle earlier; the taker wins this Carreau trick; I have neither Carreau nor trump. */
const lowDiscard = () => buildCtx({
  seat: 0, taker: 1, emptyTricks: 1,
  completed: [[{ seat: 1, card: 'H05' }, { seat: 2, card: 'C04' }, { seat: 3, card: 'H07' }, { seat: 0, card: 'H09' }]],
  hand: ['S09', 'S03', 'C08', 'C06', 'C02', 'H10', 'H04', 'H02'],
  trick: [{ seat: 1, card: 'D10' }, { seat: 2, card: 'D07' }, { seat: 3, card: 'D02' }],
});

/** Partner 2 wins with the Roi de Trèfle after the taker; I discard (no Trèfle, no trump). */
const chargeDiscard = () => buildCtx({
  seat: 0, taker: 1, emptyTricks: 2,
  hand: ['S13', 'S08', 'S05', 'H12', 'D14', 'D03'],
  trick: [{ seat: 1, card: 'C05' }, { seat: 2, card: 'C14' }, { seat: 3, card: 'C02' }],
});

/** The taker (3) leads Cœur; I am fond, second to play, with the Roi third. */
const takerLeadKing = () => buildCtx({
  seat: 0, taker: 3, emptyTricks: 2,
  hand: ['H14', 'H06', 'H03', 'S05', 'D07', 'C04', 'T06'],
  trick: [{ seat: 3, card: 'H05' }],
});

/** Partner 2 leads the Cavalier de Pique, partner 3 follows; I hold a low doubleton; the taker plays last. */
const partnerLeadDoubleton = () => buildCtx({
  seat: 0, taker: 1, emptyTricks: 2,
  hand: ['S09', 'S03', 'H05', 'D07', 'C04', 'T06'],
  trick: [{ seat: 2, card: 'S12' }, { seat: 3, card: 'S04' }],
});

/** Fond (2) leads a trump, milieu (3) follows; I am devant (taker 1 plays after me). */
const fondTrumpLead = () => buildCtx({
  seat: 0, taker: 1, emptyTricks: 2,
  hand: ['T11', 'T15', 'T18', 'H05', 'D07', 'C04', 'S09'],
  trick: [{ seat: 2, card: 'T06' }, { seat: 3, card: 'T09' }],
});

/** Early: partners lead and follow Carreau, I am void and must ruff in front of the taker. */
const earlyRuff = () => buildCtx({
  seat: 0, taker: 1, emptyTricks: 2,
  hand: ['T03', 'T13', 'T19', 'H05', 'C04', 'S09'],
  trick: [{ seat: 2, card: 'D05' }, { seat: 3, card: 'D09' }],
});

/** The taker (3) leads Trèfle; I am second with 5 Trèfles and the Excuse. */
const excuseTakerSuit = () => buildCtx({
  seat: 0, taker: 3, emptyTricks: 1,
  hand: ['EX', 'C13', 'C09', 'C07', 'C05', 'C02', 'T04', 'H06'],
  trick: [{ seat: 3, card: 'C04' }],
});

/** The taker (3) leads the Roi de Pique (master); I am second with low Piques and the Excuse. */
const excuseEarly = () => buildCtx({
  seat: 0, taker: 3, emptyTricks: 1,
  hand: ['EX', 'S05', 'S03', 'H06', 'D09', 'T04'],
  trick: [{ seat: 3, card: 'S14' }],
});

/** The taker (1) showed a poignée of 10; I lead. */
const poigneeShown = () => buildCtx({
  seat: 0, taker: 1, emptyTricks: 1,
  poignees: [{ seat: 1, size: 'simple', cards: ['T21', 'T20', 'T19', 'T18', 'T17', 'T16', 'T14', 'T12', 'T11', 'T02'] }],
  hand: ['EX', 'T09', 'T04', 'S10', 'S06', 'H08', 'D07', 'C05', 'C03'],
});

/** Milieu (taker 2), the 21 without another big trump and without the Petit. */
const t21Lead = () => buildCtx({
  seat: 0, taker: 2,
  hand: ['T21', 'T09', 'T04', 'S10', 'S06', 'H08', 'H07', 'D07', 'D05', 'C05', 'C03'],
});

/** Fond (taker 3), 6 trumps including the 19. */
const fondTrumps = () => buildCtx({
  seat: 0, taker: 3,
  hand: ['T19', 'T12', 'T10', 'T08', 'T05', 'T02', 'S14', 'S06', 'H08', 'H07', 'D07', 'C05', 'C03'],
});

/** Chien with the Roi de Cœur and 3 Piques; I lead from devant. */
const chienRead = () => buildCtx({
  seat: 0, taker: 1,
  chienSeen: ['H14', 'S02', 'S05', 'S07', 'D03', 'C06'],
  hand: ['H10', 'H06', 'S10', 'S09', 'D08', 'D04', 'C09', 'C04', 'T04', 'T10'],
});

/** The taker led Carreau earlier; I hold the Petit and a doubleton Cœur; partner 2 led the Roi de Trèfle. */
const laterLead = () => buildCtx({
  seat: 0, taker: 1, emptyTricks: 1,
  completed: [
    [{ seat: 1, card: 'D06' }, { seat: 2, card: 'D02' }, { seat: 3, card: 'D04' }, { seat: 0, card: 'D03' }],
    [{ seat: 2, card: 'C14' }, { seat: 3, card: 'C02' }, { seat: 0, card: 'C04' }, { seat: 1, card: 'C06' }],
  ],
  hand: ['T01', 'T07', 'T11', 'D09', 'D05', 'H09', 'H04', 'C08', 'C03', 'S10', 'S08', 'S06'],
});

/** The taker (1) leads the 20; I am devant, last to play (regression: DEF-25 is for fond's lead only). */
const takerTrumpLead = () => buildCtx({
  seat: 0, taker: 1, emptyTricks: 2,
  hand: ['T12', 'T10', 'T03', 'H05', 'D07'],
  trick: [{ seat: 1, card: 'T20' }, { seat: 2, card: 'T04' }, { seat: 3, card: 'T06' }],
});

/** Review fix 1: a weak hand with no Roi or Dame anywhere, first lead. */
const WEAK_HAND: CardId[] = ['H12', 'H09', 'H03', 'S11', 'S06', 'S04', 'D10', 'D08', 'D05', 'D02', 'C07', 'C04', 'C03', 'T02', 'T05', 'T09', 'T13', 'EX'];
const weakFond = () => buildCtx({ seat: 0, taker: 3, hand: WEAK_HAND });
const weakMilieu = () => buildCtx({ seat: 0, taker: 2, hand: WEAK_HAND });

/** Review fix 3: Roi-Cavalier third with 4 trumps, first lead from devant. */
const kingThird = () => buildCtx({
  seat: 0, taker: 1,
  hand: ['H14', 'H12', 'H04', 'S08', 'S05', 'D09', 'D06', 'C08', 'C05', 'T03', 'T07', 'T11', 'T15'],
});

/** Controller: the taker (1) led Pique, partner 2 wins with the Roi, partner 3 follows; I am last, void, and must ruff. */
const forcedRuffPartnerSide = () => buildCtx({
  seat: 0, taker: 1, emptyTricks: 2,
  hand: ['T04', 'T11', 'T17', 'H05', 'D07'],
  trick: [{ seat: 1, card: 'S05' }, { seat: 2, card: 'S14' }, { seat: 3, card: 'S08' }],
});


/** Partner 2 (fond) made the defence's first trump lead, partner 3 put the Excuse on it (FFT "stop"); I now lead
 *  from devant with the 20, 5 trumps and a chien without trumps (a DEF-60 hunt otherwise). */
const HUNT_HAND: CardId[] = ['T20', 'T15', 'T10', 'T07', 'T03', 'S08', 'S06', 'S11', 'H09', 'H04', 'H11', 'D10', 'D08', 'C07', 'C04', 'C02'];
const stopSignalSpec = (partner3: CardId = 'EX'): CtxSpec => ({
  seat: 0, taker: 1, emptyTricks: 1,
  chienSeen: ['S01', 'S02', 'H05', 'D03', 'C06', 'C09'],
  completed: [[{ seat: 2, card: 'T05' }, { seat: 3, card: partner3 }, { seat: 0, card: 'T09' }, { seat: 1, card: 'T14' }]],
  hand: HUNT_HAND,
});
const stopSignal = (partner3: CardId = 'EX') => buildCtx(stopSignalSpec(partner3));

/** I led the Roi then the Dame de Pique; partner 2 played the 9 then the 3 (FFT high-low doubleton); I lead again. */
const highLow = (round2: { p2: CardId; taker: CardId } = { p2: 'S03', taker: 'S06' }, round1p2: CardId = 'S09') => buildCtx({
  seat: 0, taker: 1, emptyTricks: 2,
  completed: [
    [{ seat: 0, card: 'S14' }, { seat: 1, card: 'S05' }, { seat: 2, card: round1p2 }, { seat: 3, card: 'S02' }],
    [{ seat: 0, card: 'S13' }, { seat: 1, card: round2.taker }, { seat: 2, card: round2.p2 }, { seat: 3, card: 'S04' }],
  ],
  hand: ['S08', 'S07', 'H06', 'H03', 'D09', 'D05', 'C08', 'C04', 'T05', 'T09', 'T12', 'T15'],
});

const SITUATIONS: Record<string, () => PlayCtx> = {
  chargeSafe, chargeUnsafe, petitUnderMaster, petitUnderWeak, fondFirstLead, hunt, noProtection,
  firstTrumpLead, voidLead, forcedOverruff, milieuTrump, lowDiscard, chargeDiscard, takerLeadKing,
  partnerLeadDoubleton, fondTrumpLead, earlyRuff, excuseTakerSuit, excuseEarly, poigneeShown, t21Lead, fondTrumps,
  chienRead, laterLead, takerTrumpLead, weakFond, weakMilieu, kingThird, forcedRuffPartnerSide,
  stopSignal: () => stopSignal(), highLow: () => highLow(),
};

describe('registry', () => {
  it('ids are KB ids; all.ts registers the defence list', () => {
    expect(DEFENSE_HEURISTICS.length).toBeGreaterThan(15);
    for (const h of DEFENSE_HEURISTICS) {
      expect(h.id).toMatch(/^(DEF|MIS|GEN)-\d{2}$/);
      expect(h.role).toBe('defense');
      expect(HEURISTICS).toContain(h);
    }
    expect(new Set(DEFENSE_HEURISTICS.map((h) => h.id)).size).toBe(DEFENSE_HEURISTICS.length);
  });
});

describe('brief situations', () => {
  it('partner wins with the 19 after the taker played, I am last → charge the Roi (DEF-47)', () => {
    const ctx = chargeSafe();
    expect(ctx.legal).toEqual(['H14', 'H03', 'EX']);
    const top = best(ctx);
    expect(top.card).toBe('H14');
    const r = reasonOf(ctx, 'H14', 'DEF-47')!;
    expect(r.weight).toBeGreaterThanOrEqual(30);
    expect(r.text).toContain('Roi de Cœur');
    expect(r.text).toContain('le preneur a déjà joué');
    expect(r.text).toMatch(/^Votre partenaire \(.*\) remporte ce pli à coup sûr/);
  });

  it('a partner still to play after me: only the defence is sure to win, not the named partner (DEF-47)', () => {
    // The taker (2) led Cœur, partner 3 ruffed with the 19; partner 1 plays after me and could over-ruff.
    const ctx = buildCtx({
      seat: 0, taker: 2, emptyTricks: 3,
      hand: ['H14', 'H03', 'S05', 'S08', 'D07', 'C04', 'T06'],
      trick: [{ seat: 2, card: 'H07' }, { seat: 3, card: 'T19' }],
    });
    const r = reasonOf(ctx, 'H14', 'DEF-47')!;
    expect(r.weight).toBeGreaterThan(0);
    expect(r.text).toMatch(/^Votre camp remporte ce pli à coup sûr/);
    expect(r.text).not.toMatch(/partenaire \(.*\) remporte/);
  });

  it('taker still to play after me, partner winning with the 10 → do not charge the Roi (MIS-10)', () => {
    const ctx = chargeUnsafe();
    expect(best(ctx).card).toBe('H03');
    const r = reasonOf(ctx, 'H14', 'MIS-10')!;
    expect(r.weight).toBeLessThan(-10);
    expect(r.text).toMatch(/preneur \(votre voisin de droite\)/);
    expect(reasonIds(ctx, 'H14')).not.toContain('DEF-47');
  });

  it("Petit with 3 trumps, void, partner's master 20 in the trick, taker yet to play → Petit under the 20 (DEF-55)", () => {
    const ctx = petitUnderMaster();
    expect(ctx.legal).toEqual(['T01', 'T06', 'T09']);
    expect(best(ctx).card).toBe('T01');
    expect(reasonOf(ctx, 'T01', 'DEF-55')!.weight).toBeGreaterThanOrEqual(30);
    expect(reasonOf(ctx, 'T01', 'DEF-55')!.text).toContain("20 d'atout");
  });

  it('first lead from fond with no information → not the suit of the Roi sec (DEF-13, MIS-07)', () => {
    const ctx = fondFirstLead();
    expect(best(ctx).card).not.toBe('H14');
    expect(score(ctx, 'H14')).toBeLessThan(0);
    expect(reasonIds(ctx, 'H14')).toContain('DEF-13');
    // Opening a suit without an honour from fond is discouraged; the Roi second (D14 D05) is the lead.
    expect(reasonIds(ctx, 'S07')).toContain('MIS-07');
    expect(best(ctx).card).toBe('D14');
  });
});

describe('charging and discards (DEF-41/45/47, MIS-11)', () => {
  it('the Excuse is not wasted on a trick the defence surely wins (DEF-71)', () => {
    expect(reasonOf(chargeSafe(), 'EX', 'DEF-71')!.weight).toBeLessThan(0);
  });

  it('charges the endangered Roi second, keeps the Dame third in an unopened suit', () => {
    const ctx = chargeDiscard();
    expect(best(ctx).card).toBe('D14');
    expect(reasonOf(ctx, 'H12', 'DEF-47')!.weight).toBeGreaterThan(0);
    expect(reasonOf(ctx, 'S13', 'MIS-11')!.weight).toBeLessThan(0);
    expect(reasonIds(ctx, 'S13')).not.toContain('DEF-47');
  });

  it('low discard: shortest suit, not the suit a partner already discarded (DEF-45 / MIS-12)', () => {
    const ctx = lowDiscard();
    expect(best(ctx).card).toBe('S03');
    expect(reasonOf(ctx, 'S03', 'DEF-45')!.text).toContain('Trèfle');
  });
});

describe('Petit protection (DEF-55)', () => {
  it('does not slip the Petit under a partner trump the taker behind may over-ruff', () => {
    const ctx = petitUnderWeak();
    expect(best(ctx).card).not.toBe('T01');
    expect(reasonOf(ctx, 'T01', 'DEF-55')!.weight).toBeLessThan(0);
  });
});

describe('trump leads and chasse au Petit (DEF-16, DEF-60, DEF-31)', () => {
  it('chien without trumps and the 20 in hand → lead a small even trump, keep the 20', () => {
    const ctx = hunt();
    const top = best(ctx);
    expect(top.card).toBe('T10');
    expect(reasonIds(ctx, 'T10')).toEqual(expect.arrayContaining(['DEF-60', 'DEF-31']));
    expect(reasonOf(ctx, 'T10', 'DEF-60')!.text).toMatch(/chien/);
    expect(reasonIds(ctx, 'T20')).not.toContain('DEF-60');
  });

  it('without the 19, 20 or 21 no trump lead (DEF-16 / MIS-08)', () => {
    const ctx = noProtection();
    for (const t of ['T15', 'T10', 'T07', 'T05']) expect(reasonOf(ctx, t, 'DEF-16')!.weight).toBeLessThan(0);
    expect(best(ctx).card.startsWith('T')).toBe(false);
  });
});

describe('Excuse in defence (DEF-34)', () => {
  it("Excuse on the defence's first trump lead when holding the Petit = stop trumps", () => {
    const ctx = firstTrumpLead();
    expect(ctx.legal).toEqual(['EX', 'T12']);
    expect(best(ctx).card).toBe('EX');
    expect(reasonOf(ctx, 'EX', 'DEF-34')!.text).toMatch(/arrêtez l'atout/);
  });
});

describe('computer defenders read the FFT signals they are taught (DEF-34, DEF-33)', () => {
  it("after a partner's Excuse \"stop\" on the first defence trump lead, no more trump leads", () => {
    const control = stopSignal('T02');
    expect(best(control).card.startsWith('T')).toBe(true); // without the signal: chasse au Petit (DEF-60)
    const ctx = stopSignal();
    expect(best(ctx).card.startsWith('T')).toBe(false);
    for (const t of ['T15', 'T10', 'T07', 'T03']) {
      const r = reasonOf(ctx, t, 'DEF-34')!;
      expect(r.weight).toBeLessThan(0);
      expect(r.text).toMatch(/arrêtez l'atout/);
    }
    expect(reasonIds(ctx, 'T10')).not.toContain('DEF-60');
  });

  it('no "stop" reading when I hold the Petit or it is known to be with the taker', () => {
    const mine = buildCtx({ ...stopSignalSpec(), hand: HUNT_HAND.map((c) => (c === 'T03' ? 'T01' : c)) });
    for (const t of ['T15', 'T10', 'T07']) expect(reasonIds(mine, t)).not.toContain('DEF-34');
    const chien = buildCtx({ ...stopSignalSpec(), chienSeen: ['T01', 'S02', 'H05', 'D03', 'C06', 'C09'] });
    expect(chien.inf.knownHolders['T01']).toBe(1);
    for (const t of ['T15', 'T10', 'T07', 'T03']) expect(reasonIds(chien, t)).not.toContain('DEF-34');
  });

  it("no early Excuse on a partner's first defence trump lead without the Petit (it would read as « arrêtez l'atout »)", () => {
    // Taker 3; partner 1 leads the defence's first trump, partner 2 follows, the taker wins with the 18; I am last.
    const spec = (hand: CardId[]) => buildCtx({
      seat: 0, taker: 3, emptyTricks: 2,
      hand,
      trick: [{ seat: 1, card: 'T05' }, { seat: 2, card: 'T07' }, { seat: 3, card: 'T18' }],
    });
    const ctx = spec(['EX', 'T04', 'T09', 'T11', 'S05', 'H07', 'D09', 'C03']);
    const r = reasonOf(ctx, 'EX', 'DEF-70')!;
    expect(r.weight).toBeLessThan(0);
    expect(r.text).toMatch(/arrêtez l'atout/);
    expect(best(ctx).card).not.toBe('EX');
    // The DEF-34 sender (Petit, ≤ 5 trumps) still plays it.
    const sender = spec(['EX', 'T01', 'T04', 'T09', 'S05', 'H07', 'D09', 'C03']);
    expect(best(sender).card).toBe('EX');
    expect((reasonOf(sender, 'EX', 'DEF-70')?.weight ?? 0)).toBeGreaterThanOrEqual(0);
  });

  it("after a partner's high-low doubleton, return the suit for his ruff on the third round", () => {
    const ctx = highLow();
    expect(best(ctx).card).toBe('S07');
    const r = reasonOf(ctx, 'S07', 'DEF-33')!;
    expect(r.weight).toBeGreaterThan(0);
    expect(r.text).toMatch(/doubleton/);
    expect(r.text).toContain('le 9 de Pique');
    expect(r.text).toContain("il n'en a probablement plus et pourra couper");
  });

  it('no ruff lead when the partner played low-high, or when the taker is void in the suit too', () => {
    expect(reasonIds(highLow({ p2: 'S09', taker: 'S06' }, 'S03'), 'S07')).not.toContain('DEF-33');
    expect(reasonIds(highLow({ p2: 'S03', taker: 'T04' }), 'S07')).not.toContain('DEF-33');
  });
});

describe('leads by position (MIS-07, DEF-23)', () => {
  it('opening a suit without honour: discouraged from fond, not from devant', () => {
    const hand: CardId[] = ['S10', 'S07', 'S04', 'H14', 'H05', 'D08', 'C06', 'T04', 'T09'];
    const fond = buildCtx({ seat: 0, taker: 3, hand });
    const devant = buildCtx({ seat: 0, taker: 1, hand });
    expect(reasonIds(fond, 'S04')).toContain('MIS-07');
    expect(reasonIds(devant, 'S04')).not.toContain('MIS-07');
    expect(score(devant, 'S04')).toBeGreaterThan(score(fond, 'S04'));
  });

  it("leads a small card into the taker's void to make him ruff", () => {
    const ctx = voidLead();
    expect(best(ctx).card).toBe('H02');
    expect(reasonOf(ctx, 'H02', 'DEF-23')!.text).toMatch(/coupe|couper/);
    expect(score(ctx, 'H13')).toBeLessThan(0);
  });
});

describe('trumping on a partner (MIS-13, DEF-26)', () => {
  it('forced to over-ruff a partner after the taker played → smallest over-ruff, no self-contradiction', () => {
    const ctx = forcedOverruff();
    expect(ctx.legal).toEqual(['T13', 'T18', 'T21', 'EX']);
    expect(best(ctx).card).toBe('T13');
    expect(scoreCard(ctx, 'T13', ALL).reasons.every((r) => r.weight >= 0)).toBe(true);
  });

  it("devant does not put a big trump on milieu's trump lead", () => {
    const ctx = milieuTrump();
    expect(ctx.legal).toEqual(['T08', 'T17']);
    expect(best(ctx).card).toBe('T08');
    expect(reasonOf(ctx, 'T17', 'DEF-26')!.weight).toBeLessThan(0);
  });
});

describe('more defence families', () => {
  it("keeps the Roi on the taker's lead in his suit (DEF-20 / MIS-17)", () => {
    const ctx = takerLeadKing();
    expect(best(ctx).card).toBe('H03');
    expect(reasonOf(ctx, 'H14', 'DEF-20')!.weight).toBeLessThan(0);
  });

  it('FFT signals: doubleton high first (DEF-33), Excuse on the taker suit held 5th (DEF-34)', () => {
    expect(best(partnerLeadDoubleton()).card).toBe('S09');
    expect(reasonIds(partnerLeadDoubleton(), 'S09')).toContain('DEF-33');
    const ex = excuseTakerSuit();
    expect(best(ex).card).toBe('EX');
    expect(reasonOf(ex, 'EX', 'DEF-34')!.text).toContain('je tiens Trèfle');
  });

  it("devant puts its biggest trump on fond's trump lead (DEF-25); an early ruff uses a middle trump (DEF-28)", () => {
    expect(best(fondTrumpLead()).card).toBe('T18');
    expect(best(earlyRuff()).card).toBe('T13');
    const t = takerTrumpLead();
    for (const c of t.legal) expect(reasonIds(t, c)).not.toContain('DEF-25');
    expect(best(t).card).toBe('T03');
  });

  it('Excuse: shown early on a lost trick (DEF-70), kept against a poignée (DEF-72), no trump leads then (DEF-61)', () => {
    expect(best(excuseEarly()).card).toBe('EX');
    const pg = poigneeShown();
    expect(reasonOf(pg, 'EX', 'DEF-72')!.weight).toBeLessThan(0);
    expect(reasonOf(pg, 'T09', 'DEF-61')!.text).toContain('poignée de 10 atouts');
  });

  it('the 21 alone is cashed early (DEF-59); fond with 6 trumps and the 19 leads a small trump (DEF-12)', () => {
    expect(best(t21Lead()).card).toBe('T21');
    const f = fondTrumps();
    expect(reasonIds(f, 'T10')).toEqual(expect.arrayContaining(['DEF-12', 'DEF-31']));
    expect(reasonOf(f, 'T19', 'DEF-13')!.weight).toBeLessThan(0);
  });

  it("reads the chien (MIS-15), avoids the taker's suit (DEF-19), never leads the Petit (DEF-55)", () => {
    const c = chienRead();
    expect(reasonOf(c, 'H10', 'MIS-15')!.text).toContain('Roi de Cœur était au chien');
    expect(reasonOf(c, 'S09', 'MIS-15')!.text).toContain('probablement');
    const l = laterLead();
    expect(reasonOf(l, 'D09', 'DEF-19')!.weight).toBeLessThan(0);
    expect(reasonOf(l, 'T01', 'DEF-55')!.weight).toBeLessThanOrEqual(-30);
    expect(reasonIds(l, 'H04')).toContain('DEF-57');
  });
});

describe('review fixes (round 1)', () => {
  it('weak hand from fond or milieu: leads a short suit (DEF-10), not the Excuse or a trump', () => {
    for (const ctx of [weakFond(), weakMilieu()]) {
      const top = best(ctx);
      expect(['S06', 'C07']).toContain(top.card);
      expect(reasonIds(ctx, top.card)).toContain('DEF-10');
      expect(score(ctx, 'EX')).toBeLessThan(0);
      expect(reasonOf(ctx, 'EX', 'DEF-70')!.text).toMatch(/N'entamez pas l'Excuse/);
      for (const c of ['S04', 'D05', 'C03']) expect(reasonIds(ctx, c)).not.toContain('MIS-07');
    }
  });

  it('MIS-07 needs a better lead no rule discourages: a Roi suit the taker led (DEF-19) is not one', () => {
    // Fond (taker 3); my Roi-4th de Cœur suit was opened by the taker; 6 trumps, so DEF-13 allows Roi 4th.
    const ctx = buildCtx({
      seat: 0, taker: 3, emptyTricks: 1,
      completed: [[{ seat: 3, card: 'H05' }, { seat: 0, card: 'H03' }, { seat: 1, card: 'H07' }, { seat: 2, card: 'H10' }]],
      hand: ['H14', 'H09', 'H06', 'H02', 'S08', 'S05', 'S02', 'D07', 'D04', 'C09', 'C06', 'T04', 'T08', 'T10', 'T12', 'T15', 'T17'],
    });
    expect(reasonOf(ctx, 'H09', 'DEF-19')!.weight).toBeLessThan(0);
    for (const c of ['S08', 'D07', 'C09']) expect(reasonIds(ctx, c)).not.toContain('MIS-07');
  });

  it('MIS-07 still applies when a suit with a Roi or Dame offers a better lead', () => {
    expect(reasonIds(fondFirstLead(), 'S07')).toContain('MIS-07');
  });

  it('DEF-11 names the suit shape, not the trump count, with fewer than 6 trumps', () => {
    const r = reasonOf(kingThird(), 'H14', 'DEF-11')!;
    expect(r.text).toContain('Roi troisième');
    expect(r.text).not.toMatch(/atouts/);
  });

  it("last seat forced to ruff a partner's winning side card: the smallest trump", () => {
    const ctx = forcedRuffPartnerSide();
    expect(ctx.legal).toEqual(['T04', 'T11', 'T17']);
    expect(best(ctx).card).toBe('T04');
    expect(reasonIds(ctx, 'T04')).toContain('MIS-13');
  });
});

describe('review fixes (round 2)', () => {
  it('a non-weak hand (6 trumps with the 16 and 18) gets no DEF-10 "Main faible"', () => {
    const ctx = buildCtx({
      seat: 0, taker: 2,
      hand: ['T18', 'T16', 'T11', 'T08', 'T06', 'T03', 'H14', 'H09', 'H03', 'S08', 'S05', 'D09', 'D04', 'C10', 'C06', 'C02'],
    });
    for (const c of ctx.legal) {
      expect(reasonIds(ctx, c)).not.toContain('DEF-10');
      for (const r of scoreCard(ctx, c, ALL).reasons) expect(r.text).not.toContain('Main faible');
    }
  });

  it('a weak profile never gets a small card from a Roi suit from DEF-10', () => {
    const ctx = buildCtx({
      seat: 0, taker: 2,
      hand: ['H14', 'H09', 'H03', 'S08', 'S06', 'S04', 'D10', 'D08', 'D05', 'D02', 'C07', 'C04', 'C03', 'T02', 'T05', 'T09', 'T13', 'EX'],
    });
    for (const c of ['H09', 'H03']) expect(reasonIds(ctx, c)).not.toContain('DEF-10');
    expect(reasonIds(ctx, 'S06')).toContain('DEF-10');
  });

  it('DEF-10 says "une couleur courte" when a shorter singleton exists', () => {
    const ctx = buildCtx({
      seat: 0, taker: 2,
      hand: ['H09', 'S08', 'S06', 'S04', 'D10', 'D08', 'D05', 'D02', 'C07', 'C04', 'C03', 'C02', 'T02', 'T05', 'T09', 'T13'],
    });
    expect(reasonOf(ctx, 'S06', 'DEF-10')!.text).toContain('une couleur courte');
  });

  it('DEF-60 chien-trumps text is hedged for a hand without the Petit', () => {
    const ctx = buildCtx({
      seat: 0, taker: 1,
      chienSeen: ['T03', 'T07', 'T12', 'S02', 'H05', 'D03'],
      hand: ['T20', 'T10', 'T06', 'S10', 'S06', 'H09', 'H04', 'D10', 'D08', 'C07', 'C04'],
    });
    const r = reasonOf(ctx, 'T10', 'DEF-60')!;
    expect(r.weight).toBeLessThan(0);
    expect(r.text).toContain("s'il est chez un partenaire");
    expect(r.text).not.toContain('de votre camp');
  });
});

describe("opponent trumps from a defender's seat (util generalisation)", () => {
  it('counts the taker as the opponent and says the partners may hold some', () => {
    const ctx = hunt();
    const t = oppTrumps(ctx);
    expect(t.subject).toBe('le preneur');
    expect(t.exact).toBe(false);
    expect(oppTrumpsText(t)).toMatch(/^le preneur a au plus \d+ atouts \(certains sont peut-être chez vos partenaires\)$/);
    const sans = buildCtx({ seat: 0, taker: 1, contract: 'garde_sans', hand: ['T05', 'S04'] });
    expect(oppTrumpsText(oppTrumps(sans))).toContain('chez vos partenaires ou au chien');
  });
});

describe('sign consistency', () => {
  it('no two heuristics disagree in sign on the same card', () => {
    for (const [name, make] of Object.entries(SITUATIONS)) {
      const ctx = make();
      for (const c of ctx.legal) {
        const rs = scoreCard(ctx, c, ALL).reasons.filter((r) => r.weight !== 0);
        const signs = new Set(rs.map((r) => Math.sign(r.weight)));
        expect(signs.size, `${name} ${c}: ${rs.map((r) => `${r.id}:${r.weight}`).join(', ')}`).toBeLessThanOrEqual(1);
      }
    }
  });
});
