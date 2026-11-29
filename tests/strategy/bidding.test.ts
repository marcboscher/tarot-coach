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

// 52 points, close to Garde: 21 + Excuse, 6 trumps, Rois ♠ ♥, Dame ♠, 5 Piques.
const NEAR_GARDE = ['T21', 'T15', 'T12', 'T09', 'T05', 'T02', 'EX', 'S14', 'S13', 'S10', 'S06', 'S04', 'H14', 'H03', 'D02', 'D05', 'C03', 'C07'];
// 44 points: a plain Prise. Same shape without the Dame ♠ and with a Cavalier ♥ instead of the Roi.
const PRISE = ['T21', 'T15', 'T12', 'T09', 'T05', 'T02', 'EX', 'S14', 'S03', 'S10', 'S06', 'S04', 'H12', 'H03', 'D02', 'D05', 'C03', 'C07'];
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
    expect(handPoints(PRISE).total).toBe(44);
    expect(a.recommended).toBe('prise');
    expect(row(a, 'garde').verdict).toBe('déconseillé');
    const bid02 = row(a, 'prise').reasons.find((r) => r.id === 'BID-02');
    expect(bid02?.confidence).toBe('disputed');
  });

  it('a hand close to Garde strength bids Garde (BID-02, disputed point adjustment)', () => {
    const a = bidAdvice(info(NEAR_GARDE));
    expect(handPoints(NEAR_GARDE).total).toBe(52);
    const g = row(a, 'garde');
    const bid02 = g.reasons.find((r) => r.id === 'BID-02');
    expect(bid02?.confidence).toBe('disputed');
    expect(bid02!.weight).toBeGreaterThan(0);
    expect(g.adjusted).toBeGreaterThanOrEqual(g.threshold);
    expect(g.verdict).toBe('limite'); // reached only through the disputed BID-02
    expect(a.recommended).toBe('garde');
    expect(row(a, 'prise').reasons.find((r) => r.id === 'BID-02')!.text).toMatch(/la Garde est conseillée/);
  });

  it('BID-02 reaches 7 points below the Garde threshold (tuned in self-play): 49 bids Garde, 48 stays a Prise', () => {
    const at49 = NEAR_GARDE.map((c) => (c === 'S13' ? 'S11' : c));
    const at48 = NEAR_GARDE.map((c) => (c === 'S13' ? 'S03' : c));
    expect(handPoints(at49).total).toBe(49);
    expect(handPoints(at48).total).toBe(48);
    expect(bidAdvice(info(at49)).recommended).toBe('garde');
    expect(bidAdvice(info(at48)).recommended).toBe('prise');
  });

  it('BID-02 counts penalties but not bonuses: a 40-point hand last to speak stays a Prise', () => {
    // 7 small trumps (one big), long ♠, last after three passes: BID-15 and BID-17 bonuses do not open BID-02.
    const hand = ['T16', 'T12', 'T10', 'T08', 'T06', 'T04', 'T03', 'EX', 'S14', 'S09', 'S07', 'S05', 'S03', 'H13', 'D12', 'D06', 'C11', 'C05'];
    expect(handPoints(hand).total).toBe(40);
    const a = bidAdvice(info(hand, ['passe', 'passe', 'passe']));
    expect(row(a, 'garde').reasons.some((r) => r.id === 'BID-02')).toBe(false);
    expect(a.recommended).toBe('prise');
  });

  it('a near-Garde hand does not overcall an earlier Prise (BID-16, no BID-02 after a bid)', () => {
    const a = bidAdvice(info(NEAR_GARDE, ['prise']));
    expect(row(a, 'garde').reasons.some((r) => r.id === 'BID-02')).toBe(false);
    expect(a.recommended).toBe('passe');
  });

  it('soft heuristics are point adjustments and do not compound into verdict steps', () => {
    // Few controls and no long suit: BID-07 and BID-04 lower the count, never the verdict by steps.
    const hand = ['T21', 'T18', 'T14', 'T11', 'T09', 'T06', 'T03', 'EX', 'S13', 'S07', 'S05', 'H12', 'H06', 'H04', 'D11', 'D08', 'D05', 'C09'];
    const p = row(bidAdvice(info(hand)), 'prise');
    const soft = p.reasons.filter((r) => r.id === 'BID-07' || r.id === 'BID-04');
    expect(soft.length).toBe(2);
    expect(p.adjusted).toBe(p.score + soft.reduce((n, r) => n + r.weight, 0));
    for (const r of soft) expect(r.text).toMatch(/points\)\.$/);
    expect(p.verdict).toBe(p.adjusted >= 44 ? 'recommandé' : p.adjusted >= 36 ? 'limite' : 'déconseillé');
  });

  it('BID-05 with a lone Petit says it has no other trump (not "que de 0 autre atout")', () => {
    const lone: CardId[] = ['T01', 'EX', 'S14', 'S13', 'S12', 'S11', 'S10', 'H14', 'H13', 'H12', 'D14', 'D13', 'D12', 'C14', 'C13', 'C12', 'C11', 'C10'];
    const texts = bidAdvice(info(lone)).options.flatMap((o) => o.reasons).filter((x) => x.id === 'BID-05').map((x) => x.text);
    expect(texts.length).toBeGreaterThan(0);
    for (const t of texts) {
      expect(t).toMatch(/^Votre Petit n'est accompagné d'aucun autre atout/);
      expect(t).not.toMatch(/que de 0/);
    }
    const four = row(bidAdvice(info(PETIT4)), 'garde').reasons.find((x) => x.id === 'BID-05')!;
    expect(four.text).toMatch(/^Votre Petit n'est accompagné que de 3 autres atouts/);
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
    expect(g.reasons.find((x) => x.id === 'BID-01')!.text).not.toMatch(/tient la Garde/);
    expect(g.reasons.find((x) => x.id === 'MIS-02')?.weight).toBe(-1);
  });

  it('a Petit 4th hand with honours falls back to Prise, not Garde or Sans', () => {
    const a = bidAdvice(info(PETIT4));
    expect(row(a, 'garde_sans').verdict).toBe('déconseillé');
    expect(a.recommended).toBe('prise');
  });

  it('never recommends a borderline Garde Sans (BID-13): picks the Garde', () => {
    // 62 points, 67 with shape, 72 after adjustments (chien reserve BID-09): Garde clear, Sans borderline.
    const hand = ['T21', 'T20', 'T19', 'T18', 'T17', 'T10', 'T07', 'EX', 'H13', 'H12', 'H10', 'H09', 'H08', 'S14', 'S02', 'D02', 'D03', 'C02'];
    const a = bidAdvice(info(hand));
    const sans = row(a, 'garde_sans');
    expect(sans.score).toBe(67);
    expect(sans.adjusted).toBe(72);
    expect(sans.reasons.find((x) => x.id === 'BID-09')!.weight).toBeGreaterThan(0);
    expect(sans.reasons.some((x) => x.id === 'BID-13')).toBe(true);
    expect(sans.verdict).toBe('déconseillé');
    expect(a.recommended).toBe('garde');
  });

  it('an earlier bid downgrades overbids (BID-16, own heuristic)', () => {
    const alone = bidAdvice(info(STRONG));
    const after = bidAdvice(info(STRONG, ['prise']));
    const r = row(after, 'garde_contre').reasons.find((x) => x.id === 'BID-16');
    expect(r?.confidence).toBe('own');
    expect(r!.weight).toBeLessThan(0);
    expect(row(after, 'garde').adjusted).toBe(row(alone, 'garde').adjusted + r!.weight);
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
    for (const h of [STRONG, WEAK, PRISE, NEAR_GARDE, PETIT4]) {
      const a = bidAdvice(info(h));
      const r = a.options.find((o) => o.bid === a.recommended)!;
      if (a.recommended !== 'passe') expect(r.adjusted).toBeGreaterThanOrEqual(r.threshold);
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
    expect(noPetit).not.toMatch(/\bPetit\b/); // the trump, not the Petite contract
    expect(all(STRONG)).not.toMatch(/[01],\d atouts/);
    expect(row(bidAdvice(info(STRONG)), 'garde_sans').vsPrevious).toMatch(/^Pas d'écart/);
  });

  it('BID-01 counts without the disputed BID-02 and says why the Garde is still close', () => {
    const g = row(bidAdvice(info(NEAR_GARDE)), 'garde');
    const text = g.reasons.find((r) => r.id === 'BID-01')!.text;
    const counted = Number(/\((\d+) après ajustements\)/.exec(text)?.[1] ?? g.score);
    expect(counted).toBeLessThan(g.threshold);
    expect(text).not.toMatch(/c'est juste/);
    expect(text).toMatch(/proche de la Garde/);
  });

  it('BID-01 names the risk when a hard flag lowered the verdict to limite', () => {
    const p = row(bidAdvice(info(PETIT4)), 'prise');
    expect(p.adjusted).toBeGreaterThanOrEqual(p.threshold + 4);
    expect(p.verdict).toBe('limite');
    const text = p.reasons.find((r) => r.id === 'BID-01')!.text;
    expect(text).not.toMatch(/c'est juste/);
    expect(text).toMatch(/abaissé/);
    expect(text).toMatch(/Petit/);
  });

  it('BID-12 only when the Garde and Garde Sans final verdicts are both playable', () => {
    // Sans borderline, then lowered by BID-13: no Garde-versus-Sans comparison.
    const hand = ['T21', 'T20', 'T19', 'T18', 'T17', 'T10', 'T07', 'EX', 'H13', 'H12', 'H10', 'H09', 'H08', 'S14', 'S02', 'D02', 'D03', 'C02'];
    const sans = row(bidAdvice(info(hand)), 'garde_sans');
    expect(sans.verdict).toBe('déconseillé');
    expect(sans.reasons.some((r) => r.id === 'BID-12')).toBe(false);
    for (const h of [STRONG, WEAK, PRISE, NEAR_GARDE, PETIT4]) {
      const a = bidAdvice(info(h));
      if (row(a, 'garde_sans').reasons.some((r) => r.id === 'BID-12')) {
        expect(row(a, 'garde').verdict).not.toBe('déconseillé');
        expect(row(a, 'garde_sans').verdict).not.toBe('déconseillé');
      }
    }
  });

  it('reasons are French sentences about this hand', () => {
    const a = bidAdvice(info(STRONG));
    const texts = row(a, 'garde').reasons.map((r) => r.text).join(' ');
    expect(texts).toMatch(/10 atouts/);
  });
});
