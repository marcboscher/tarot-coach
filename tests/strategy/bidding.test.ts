import { describe, expect, it } from 'vitest';
import type { CardId } from '../../src/engine/cards';
import type { Bid } from '../../src/engine/game';
import type { InfoSet } from '../../src/knowledge/infoset';
import { BID_THRESHOLDS, bidAdvice } from '../../src/strategy/bidding';
import { handPoints } from '../../src/strategy/handEval';
import { STRONG, WEAK } from './hands';

// Dealer 3: seat 0 bids first. `bids` are the earlier bids, seats 0.. in order.
function info(hand: CardId[], earlier: Bid[] = []): InfoSet {
  return {
    seat: earlier.length,
    dealer: 3,
    hand,
    contract: null,
    taker: null,
    bids: earlier.map((bid, seat) => ({ seat, bid })),
    chienSeen: [],
    myEcart: [],
    shownEcartTrumps: [],
    poignees: [],
    chelemAnnounced: false,
    tricks: [],
    phase: 'bidding',
  };
}

// 52 points: Prise recommended, Garde only borderline. 21 + Excuse, 6 trumps, Rois ♠ ♥, Dame ♠, 5 Piques.
const PRISE = ['T21', 'T15', 'T12', 'T09', 'T05', 'T02', 'EX', 'S14', 'S13', 'S10', 'S06', 'S04', 'H14', 'H03', 'D02', 'D05', 'C03', 'C07'];
// Petit 4th: Garde-level count but the Petit is a liability.
const PETIT4 = ['T21', 'T20', 'T01', 'T04', 'EX', 'S14', 'S13', 'S12', 'S11', 'S10', 'S09', 'H14', 'H13', 'D14', 'D13', 'C14', 'C02', 'C03'];

const row = (a: ReturnType<typeof bidAdvice>, b: Bid) => a.options.find((o) => o.bid === b)!;

describe('bidAdvice', () => {
  it('exposes the Scale A thresholds', () => {
    expect(BID_THRESHOLDS).toEqual({ prise: 40, garde: 56, garde_sans: 71, garde_contre: 81 });
  });

  it('strong hand scores ≥ 81 and is advised Garde Sans or Garde Contre', () => {
    expect(handPoints(STRONG).total).toBeGreaterThanOrEqual(81);
    const a = bidAdvice(info(STRONG));
    expect(['garde_contre', 'garde_sans']).toContain(a.recommended);
  });

  it('weak hand passes', () => {
    const a = bidAdvice(info(WEAK));
    expect(a.recommended).toBe('passe');
    expect(row(a, 'prise').verdict).toBe('déconseillé');
  });

  it('lists every bid in order with multiplier, stake and chien', () => {
    const a = bidAdvice(info(STRONG));
    expect(a.options.map((o) => o.bid)).toEqual(['passe', 'prise', 'garde', 'garde_sans', 'garde_contre']);
    expect(a.options.map((o) => o.mult)).toEqual([0, 1, 2, 4, 6]);
    const g = row(a, 'garde');
    expect(g.stakeMin).toBe(50);
    expect(g.petitAuBoutValue).toBe(20);
    expect(g.chien).toBe('Le chien est montré à tous puis vous écartez 6 cartes.');
    expect(row(a, 'garde_sans').chien).toBe('Le chien vous revient sans être vu.');
    expect(row(a, 'garde_contre').chien).toBe('Le chien va à la défense, sans être vu.');
    expect(row(a, 'passe')).toMatchObject({ mult: 0, stakeMin: 0, chien: '' });
    for (const o of a.options.slice(1)) expect(o.vsPrevious.length).toBeGreaterThan(10);
  });

  it('uses total for Prise/Garde and withShape for Sans/Contre', () => {
    const a = bidAdvice(info(STRONG));
    expect(row(a, 'garde').score).toBe(84);
    expect(row(a, 'garde_sans').score).toBe(95);
    expect(row(a, 'garde_contre').threshold).toBe(81);
  });

  it('marks bids at or below the current highest bid impossible', () => {
    const a = bidAdvice(info(STRONG, ['passe', 'garde']));
    expect(row(a, 'prise').verdict).toBe('impossible');
    expect(row(a, 'garde').verdict).toBe('impossible');
    expect(row(a, 'garde_sans').verdict).not.toBe('impossible');
    expect(row(a, 'passe').verdict).not.toBe('impossible');
  });

  it('recommends Prise on a Prise-level hand, with BID-02 only as a disputed note', () => {
    const a = bidAdvice(info(PRISE));
    expect(handPoints(PRISE).total).toBe(52);
    expect(a.recommended).toBe('prise');
    expect(row(a, 'garde').verdict).toBe('limite');
    const bid02 = row(a, 'prise').reasons.find((r) => r.id === 'BID-02');
    expect(bid02?.confidence).toBe('disputed');
  });

  it('downgrades a Petit 4th (BID-05) with a sourced reason', () => {
    const r = handPoints(PETIT4);
    expect(r.total).toBeGreaterThanOrEqual(60);
    const a = bidAdvice(info(PETIT4));
    const g = row(a, 'garde');
    const reason = g.reasons.find((x) => x.id === 'BID-05');
    expect(reason?.confidence).toBe('sourced');
    expect(reason?.text).toMatch(/Petit/);
    expect(g.verdict).not.toBe('recommandé');
    expect(g.reasons.find((x) => x.id === 'MIS-02')?.weight).toBe(-1);
  });

  it('a Petit 4th hand with honours falls back to Prise, not Garde or Sans', () => {
    const a = bidAdvice(info(PETIT4));
    expect(row(a, 'garde_sans').verdict).toBe('déconseillé');
    expect(a.recommended).toBe('prise');
  });

  it('never recommends a borderline Garde Sans (BID-13): picks the Garde', () => {
    // 67 points, 72 with shape: Garde clear, Sans borderline.
    const hand = ['T21', 'T20', 'T19', 'T18', 'T17', 'T10', 'T07', 'EX', 'H14', 'H13', 'H10', 'H09', 'H08', 'S14', 'S02', 'D02', 'D03', 'C02'];
    const a = bidAdvice(info(hand));
    const sans = row(a, 'garde_sans');
    expect(sans.score).toBe(72);
    expect(sans.reasons.some((x) => x.id === 'BID-13')).toBe(true);
    expect(sans.verdict).toBe('déconseillé');
    expect(a.recommended).toBe('garde');
  });

  it('an earlier bid downgrades overbids (BID-16, own heuristic)', () => {
    const alone = bidAdvice(info(STRONG));
    const after = bidAdvice(info(STRONG, ['prise']));
    const r = row(after, 'garde_contre').reasons.find((x) => x.id === 'BID-16');
    expect(r?.confidence).toBe('own');
    expect(row(alone, 'garde').verdict).toBe('recommandé');
    expect(row(after, 'garde').verdict).toBe('limite');
  });

  it('a strong hand still overcalls an earlier bid (BID-13 only on a borderline count)', () => {
    expect(['garde_sans', 'garde_contre']).toContain(bidAdvice(info(STRONG, ['passe', 'garde'])).recommended);
    expect(bidAdvice(info(STRONG, ['prise'])).recommended).toBe('garde_contre');
  });

  it('follows the BID-01 bands: a 56–59 hand is advised Garde', () => {
    // 58 points: 21 + Excuse, 6 trumps, Roi-Dame ♠ (6 Piques), Roi-Dame ♥.
    const hand = ['T21', 'T15', 'T12', 'T09', 'T05', 'T02', 'EX', 'S14', 'S13', 'S10', 'S07', 'S06', 'S04', 'H14', 'H13', 'H03', 'D02', 'C03'];
    const a = bidAdvice(info(hand));
    expect(row(a, 'garde').score).toBe(58);
    expect(row(a, 'garde').verdict).toBe('limite');
    expect(a.recommended).toBe('garde');
  });

  it('never recommends a bid below its threshold', () => {
    for (const h of [STRONG, WEAK, PRISE, PETIT4]) {
      const a = bidAdvice(info(h));
      const r = a.options.find((o) => o.bid === a.recommended)!;
      if (a.recommended !== 'passe') expect(r.score).toBeGreaterThanOrEqual(r.threshold);
    }
  });

  it('Sans/Contre rows use the safe-Petit argument (BID-11), not the chien one (MIS-02)', () => {
    const a = bidAdvice(info(PETIT4));
    for (const b of ['garde_sans', 'garde_contre'] as const) {
      const ids = row(a, b).reasons.map((r) => r.id);
      expect(ids).toContain('BID-11');
      expect(ids).not.toContain('MIS-02');
    }
  });

  it('French wording: agreement and no impossible claims', () => {
    const all = (h: CardId[]) => bidAdvice(info(h)).options.flatMap((o) => o.reasons.map((r) => r.text)).join(' | ');
    const weak = all(WEAK);
    expect(weak).toMatch(/Sans bout/);
    expect(weak).toMatch(/aucun gros/);
    expect(weak).not.toMatch(/0 bout|dont 0 gros/);
    // 5 big trumps but no Petit: never mention protecting it.
    const noPetit = all(['T21', 'T20', 'T19', 'T18', 'T17', 'T10', 'T07', 'EX', 'H14', 'H13', 'H10', 'H09', 'H08', 'S14', 'S02', 'D02', 'D03', 'C02']);
    expect(noPetit).not.toMatch(/Petit/);
    expect(all(STRONG)).not.toMatch(/[01],\d atouts/);
    expect(row(bidAdvice(info(STRONG)), 'garde_sans').vsPrevious).toMatch(/^Pas d'écart/);
  });

  it('reasons are French sentences about this hand', () => {
    const a = bidAdvice(info(STRONG));
    const texts = row(a, 'garde').reasons.map((r) => r.text).join(' ');
    expect(texts).toMatch(/10 atouts/);
  });
});
