import { describe, expect, it } from 'vitest';
import { MULT, NEEDED, contractLabel, scoreDeal, type ScoreInput } from '../../src/engine/scoring';
import { ALL_CARDS, isOudler, points } from '../../src/engine/cards';

// Build a pile worth exactly `pts` points with `oud` oudlers (oudlers 4.5 each, rest greedy from the other cards).
function pile(pts: number, oud: number): string[] {
  const cards = ['T01', 'T21', 'EX'].slice(0, oud);
  let total = cards.reduce((s, c) => s + points(c), 0);
  const fillers = ALL_CARDS.filter((c) => !isOudler(c)).sort((x, y) => points(y) - points(x));
  for (const f of fillers) {
    if (total + points(f) <= pts) {
      cards.push(f);
      total += points(f);
    }
  }
  expect(total).toBe(pts);
  return cards;
}

const base = (o: Partial<ScoreInput>): ScoreInput => ({
  contract: 'prise',
  taker: 1,
  takerPile: [],
  excuseAdjust: 0,
  petitAuBout: null,
  poignees: [],
  chelem: { announced: false, madeBy: null },
  ...o,
});
const sum = (d: number[]) => d.reduce((a, b) => a + b, 0);

describe('scoreDeal', () => {
  it('constants', () => {
    expect(MULT).toEqual({ prise: 1, garde: 2, garde_sans: 4, garde_contre: 6 });
    expect(NEEDED).toEqual([56, 51, 41, 36]);
    expect(contractLabel('garde_sans')).toBe('Garde Sans');
  });

  it('FFT example: Prise lost by 7, poignée simple, Petit au bout taker', () => {
    const s = scoreDeal(base({ takerPile: pile(34, 2), petitAuBout: 'taker', poignees: [{ seat: 0, size: 'simple' }] }));
    expect(s.takerPoints).toBe(34);
    expect(s.needed).toBe(41);
    expect(s.diff).toBe(7);
    expect(s.won).toBe(false);
    expect(s.perDefender).toBe(-42);
    expect(s.deltas).toEqual([42, -126, 42, 42]);
    expect(sum(s.deltas)).toBe(0);
    expect(s.lines.map((l) => [l.rule, l.value])).toEqual([
      ['regle.contrat-rempli', -32],
      ['regle.petit-au-bout', 10],
      ['regle.poignee', -20],
    ]);
  });

  it('FFT example: Garde won by 8, 2 oudlers, poignée simple, Petit au bout taker', () => {
    const s = scoreDeal(
      base({ contract: 'garde', taker: 2, takerPile: pile(49, 2), petitAuBout: 'taker', poignees: [{ seat: 3, size: 'simple' }] }),
    );
    expect(s.diff).toBe(8);
    expect(s.won).toBe(true);
    expect(s.perDefender).toBe(106);
    expect(s.deltas).toEqual([-106, -106, 318, -106]);
    expect(sum(s.deltas)).toBe(0);
  });

  it('exactly the target is a win with diff 0', () => {
    const s = scoreDeal(base({ takerPile: pile(41, 2) }));
    expect(s.won).toBe(true);
    expect(s.diff).toBe(0);
    expect(s.perDefender).toBe(25);
    expect(sum(s.deltas)).toBe(0);
  });

  it('excuseAdjust counts toward taker points', () => {
    const s = scoreDeal(base({ takerPile: pile(40, 2), excuseAdjust: 1 }));
    expect(s.takerPoints).toBe(41);
    expect(s.won).toBe(true);
  });

  it('defence Petit au bout is negative and independent of the result', () => {
    const s = scoreDeal(base({ contract: 'garde_sans', takerPile: pile(41, 2), petitAuBout: 'defense' }));
    expect(s.perDefender).toBe(25 * 4 - 40);
    expect(sum(s.deltas)).toBe(0);
  });

  it('poignée goes to the winning side (defence poignée on a won contract is negative)', () => {
    const s = scoreDeal(base({ takerPile: pile(41, 2), poignees: [{ seat: 0, size: 'double' }] }));
    expect(s.perDefender).toBe(25 + 30);
    const lost = scoreDeal(base({ takerPile: pile(30, 2), poignees: [{ seat: 0, size: 'triple' }] }));
    expect(lost.lines.find((l) => l.rule === 'regle.poignee')?.value).toBe(-40);
  });

  it('chelem bonuses are not multiplied', () => {
    const ann = scoreDeal(base({ contract: 'garde', takerPile: pile(41, 2), chelem: { announced: true, madeBy: 'taker' } }));
    expect(ann.perDefender).toBe(50 + 400);
    const not = scoreDeal(base({ contract: 'garde', takerPile: pile(41, 2), chelem: { announced: false, madeBy: 'taker' } }));
    expect(not.perDefender).toBe(50 + 200);
    const fail = scoreDeal(base({ contract: 'garde', takerPile: pile(41, 2), chelem: { announced: true, madeBy: null } }));
    expect(fail.perDefender).toBe(50 - 200);
    const def = scoreDeal(base({ contract: 'garde', takerPile: pile(10, 0), chelem: { announced: false, madeBy: 'defense' } }));
    expect(def.lines.at(-1)).toMatchObject({ rule: 'regle.chelem', value: -200 });
    expect(def.perDefender).toBe(-(25 + 46) * 2 - 200);
    for (const s of [ann, not, fail, def]) expect(sum(s.deltas)).toBe(0);
  });

  it('announced chelem made by the defence: two independent -200 lines', () => {
    const s = scoreDeal(base({ takerPile: pile(10, 0), chelem: { announced: true, madeBy: 'defense' } }));
    const ch = s.lines.filter((l) => l.rule === 'regle.chelem');
    expect(ch.map((l) => l.value)).toEqual([-200, -200]);
    expect(s.perDefender).toBe(-(25 + 46) - 400);
    expect(sum(s.deltas)).toBe(0);
  });

  it('line values sum to perDefender', () => {
    const s = scoreDeal(
      base({
        contract: 'garde_contre',
        takerPile: pile(45, 1),
        petitAuBout: 'defense',
        poignees: [{ seat: 0, size: 'simple' }, { seat: 2, size: 'double' }],
        chelem: { announced: true, madeBy: null },
      }),
    );
    expect(s.lines.reduce((a, l) => a + l.value, 0)).toBe(s.perDefender);
  });
});
