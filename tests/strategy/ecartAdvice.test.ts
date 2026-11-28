import { describe, expect, it } from 'vitest';
import { type CardId, type Suit, isKing, isTrump, rankOf, suitOf } from '../../src/engine/cards';
import { deal } from '../../src/engine/deal';
import { ecartRules, validateEcart } from '../../src/engine/ecart';
import { makeRng } from '../../src/engine/rng';
import { suggestEcart } from '../../src/strategy/ecartAdvice';

const SUITS: Suit[] = ['S', 'H', 'D', 'C'];

function hand24(seed: number): CardId[] {
  const { hands, chien } = deal(makeRng(seed), 3);
  return [...hands[0], ...chien];
}

const voids = (hand: CardId[]) => SUITS.filter((s) => !hand.some((c) => suitOf(c) === s)).length;
const len = (hand: CardId[], s: Suit) => hand.filter((c) => suitOf(c) === s).length;
/** Dames whose Roi is held in a suit of ≤ 3 cards. */
const guardedDames = (hand: CardId[]) => SUITS.filter((s) => hand.includes(`${s}14`) && hand.includes(`${s}13`) && len(hand, s) <= 3).map((s) => `${s}13`);

describe('suggestEcart', () => {
  it('always returns 6 valid cards with French reasons on 200 random Garde hands', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const h = hand24(seed);
      const { cards, reasons } = suggestEcart(h, 'garde');
      expect(cards).toHaveLength(6);
      expect(validateEcart(h, cards).ok, `seed ${seed}: ${cards.join(' ')}`).toBe(true);
      expect(reasons.length).toBeGreaterThan(0);
      for (const r of reasons) expect(r.text.length).toBeGreaterThan(10);
    }
  });

  it('makes a 2-card Pique void with 9 trumps, and says so', () => {
    const h = ['T21', 'T20', 'T18', 'T15', 'T12', 'T10', 'T08', 'T05', 'T02', 'EX', 'S07', 'S03',
      'H14', 'H10', 'H06', 'H04', 'D14', 'D12', 'D09', 'D05', 'D02', 'C10', 'C08', 'C04'];
    expect(h).toHaveLength(24);
    const { cards, reasons } = suggestEcart(h, 'garde');
    expect(cards).toEqual(expect.arrayContaining(['S07', 'S03']));
    const v = reasons.find((r) => r.id === 'ECA-02');
    expect(v?.text).toContain('Pique');
    expect(v?.text).toContain('7 de Pique');
  });

  it('keeps the Dame next to her Roi in a short suit', () => {
    // Cœur: Roi, Dame, 4. Plenty of other small cards to discard.
    const h = ['T21', 'T19', 'T14', 'T11', 'T09', 'T06', 'T03', 'H14', 'H13', 'H04',
      'S10', 'S08', 'S05', 'S02', 'D11', 'D09', 'D06', 'D03', 'D01', 'C12', 'C07', 'C06', 'C03', 'C01'];
    const { cards } = suggestEcart(h, 'garde');
    expect(cards).not.toContain('H13');
  });

  it('never discards a Dame guarded by her Roi (suit ≤ 3) when other cards can go, on 200 random hands', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const h = hand24(seed);
      const dames = guardedDames(h);
      if (dames.length === 0) continue;
      const others = [...ecartRules(h).allowed].filter((c) => !isTrump(c) && !dames.includes(c));
      if (others.length < 6) continue;
      const { cards } = suggestEcart(h, 'garde');
      for (const d of dames) expect(cards, `seed ${seed}`).not.toContain(d);
    }
  });

  it('never creates two voids with 7 trumps or fewer, nor a void with fewer than 7 (MIS-03, ECA-04)', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const h = hand24(seed);
      const trumps = h.filter(isTrump).length;
      const { cards } = suggestEcart(h, 'garde');
      const after = voids(h.filter((c) => !cards.includes(c)));
      const before = voids(h);
      if (trumps < 7) expect(after, `seed ${seed}`).toBe(before);
      else if (trumps === 7) expect(after, `seed ${seed}`).toBeLessThanOrEqual(Math.max(before, 1));
    }
  });

  it('discards the lowest non-oudler trumps when forced, and explains they are shown', () => {
    // Only 4 cards that are neither Rois nor atouts: 2 trumps must go.
    const h = ['T21', 'T20', 'T19', 'T18', 'T17', 'T16', 'T15', 'T14', 'T13', 'T12', 'T11', 'T10',
      'T09', 'T07', 'T04', 'T01', 'EX', 'S14', 'H14', 'D14', 'S03', 'H05', 'D02', 'C06'];
    const { cards, reasons } = suggestEcart(h, 'garde');
    expect(validateEcart(h, cards).ok).toBe(true);
    expect(cards.filter(isTrump).sort()).toEqual(['T04', 'T07']);
    expect(cards.some(isKing)).toBe(false);
    expect(reasons.some((r) => r.rule === 'regle.ecart' && r.text.includes('4 d\'atout'))).toBe(true);
  });

  it('banks an unguarded Dame (fragile points) when trumps are short', () => {
    // 6 trumps: no void. Carreau: Dame + 5 (no Roi) → the Dame goes to the écart.
    const h = ['T21', 'T17', 'T12', 'T09', 'T06', 'T02', 'EX', 'S14', 'S10', 'S08', 'S05', 'S04', 'S02',
      'H14', 'H09', 'H07', 'H03', 'D13', 'D05', 'C14', 'C10', 'C08', 'C06', 'C03'];
    const { cards, reasons } = suggestEcart(h, 'garde');
    expect(cards).toContain('D13');
    expect(reasons.find((r) => r.id === 'ECA-07')?.text).toContain('Dame de Carreau');
  });

  describe('fix round 1', () => {
    /** Non-Roi suits left with a lone Dame or Cavalier whose lower cards went to the écart. */
    const loneHonours = (h: CardId[], ecart: CardId[]) =>
      SUITS.filter((s) => !h.includes(`${s}14`)).flatMap((s) => {
        const kept = h.filter((c) => suitOf(c) === s && !ecart.includes(c));
        const gone = h.filter((c) => suitOf(c) === s && ecart.includes(c));
        return kept.length === 1 && rankOf(kept[0]) >= 12 && gone.some((c) => rankOf(c) < rankOf(kept[0])) ? kept : [];
      });

    it.each([1, 56])('seed %i does not end with a lone honour', (seed) => {
      const h = hand24(seed);
      expect(loneHonours(h, suggestEcart(h, 'garde').cards)).toEqual([]);
    });

    it('never leaves a lone Dame/Cavalier whose guards were discarded (seeds 1..500)', () => {
      for (let seed = 1; seed <= 500; seed++) {
        const h = hand24(seed);
        expect(loneHonours(h, suggestEcart(h, 'garde').cards), `seed ${seed}`).toEqual([]);
      }
    });

    it('two voids with 9 trumps: the limit reason says two, not one', () => {
      const h = ['T21', 'T20', 'T18', 'T15', 'T12', 'T10', 'T08', 'T05', 'T02', 'EX', 'S07', 'H03', 'H04', 'C05', 'C06',
        'D14', 'D13', 'D12', 'D11', 'D10', 'D09', 'D08', 'D07', 'D06'];
      const { reasons } = suggestEcart(h, 'garde');
      expect(reasons.filter((r) => r.id === 'ECA-02' && r.text.startsWith('Coupe'))).toHaveLength(2);
      expect(reasons.some((r) => r.text.startsWith('Deux coupes'))).toBe(true);
      expect(reasons.some((r) => /Une seule coupe|une seule coupe/.test(r.text))).toBe(false);
    });

    it('no void-limit reason when no further void was possible', () => {
      const h = ['T21', 'T20', 'T18', 'T15', 'T12', 'T10', 'T08', 'T05', 'T02', 'EX', 'S07', 'S03',
        'H14', 'H10', 'H06', 'H04', 'D14', 'D12', 'D09', 'D05', 'D02', 'C10', 'C08', 'C04'];
      const { reasons } = suggestEcart(h, 'garde');
      expect(reasons.some((r) => ['ECA-03', 'ECA-09', 'MIS-03'].includes(r.id))).toBe(false);
    });

    it('an honour banked by a void is not called badly guarded', () => {
      // 9 trumps, no Petit: Pique (Dame + 3) is voided.
      const h = ['T21', 'T20', 'T18', 'T15', 'T12', 'T10', 'T08', 'T05', 'T02', 'EX', 'S13', 'S03',
        'H14', 'H10', 'H06', 'H04', 'D14', 'D12', 'D09', 'D05', 'D02', 'C14', 'C08', 'C04'];
      const { cards, reasons } = suggestEcart(h, 'garde');
      expect(cards).toContain('S13');
      const r = reasons.filter((x) => x.id === 'ECA-07');
      expect(r.some((x) => x.text.includes('Dame de Pique') && x.text.startsWith('En coupant'))).toBe(true);
      expect(r.some((x) => x.text.includes('Dame de Pique') && x.text.includes('gardé'))).toBe(false);
    });
  });
});
