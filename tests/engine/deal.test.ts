import { describe, it, expect } from 'vitest';
import { ALL_CARDS } from '../../src/engine/cards';
import { makeRng, shuffle } from '../../src/engine/rng';
import { deal } from '../../src/engine/deal';

describe('rng', () => {
  it('is deterministic and in [0,1)', () => {
    const a = makeRng(42), b = makeRng(42);
    for (let i = 0; i < 100; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
  it('is pinned to a fixed value for a fixed seed', () => {
    expect(makeRng(42)()).toBe(0.6011037519201636);
  });
  it('shuffle with a fixed seed changes the order', () => {
    const src = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect(shuffle(src, makeRng(42))).not.toEqual(src);
  });
  it('shuffle permutes without mutating', () => {
    const src = [1, 2, 3, 4, 5, 6, 7, 8];
    const out = shuffle(src, makeRng(3));
    expect(src).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect([...out].sort()).toEqual(src);
  });
});

describe('deal', () => {
  it('gives 4x18 + 6 distinct cards', () => {
    const d = deal(makeRng(1), 0);
    expect(d.hands.length).toBe(4);
    d.hands.forEach((h) => expect(h.length).toBe(18));
    expect(d.chien.length).toBe(6);
    const all = [...d.hands.flat(), ...d.chien];
    expect(new Set(all).size).toBe(78);
    expect([...all].sort()).toEqual([...ALL_CARDS].sort());
  });
  it('is reproducible per seed', () => {
    expect(deal(makeRng(7), 2)).toEqual(deal(makeRng(7), 2));
    expect(deal(makeRng(7), 2)).not.toEqual(deal(makeRng(8), 2));
  });
});
