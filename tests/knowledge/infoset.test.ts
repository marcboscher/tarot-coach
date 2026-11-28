import { describe, expect, it } from 'vitest';
import { newDeal } from '../../src/engine/game';
import { playDeal } from './helpers';
import { infoSet } from '../../src/knowledge/infoset';

describe('infoSet', () => {
  it('Garde Sans: chienSeen is empty', () => {
    const s = playDeal('garde_sans', 0);
    expect(infoSet(s, 0).chienSeen).toEqual([]);
  });

  it('Garde: chien is seen by everyone once bidding is over, écart only by the taker', () => {
    const s = playDeal('garde', 0);
    const taker = s.taker as number;
    for (const seat of [0, 1, 2, 3]) expect(infoSet(s, seat).chienSeen).toEqual(s.chien);
    expect(infoSet(s, taker).myEcart).toEqual(s.ecart);
    const other = (taker + 1) % 4;
    expect(infoSet(s, other).myEcart).toEqual([]);
  });

  it('chien is hidden while bidding', () => {
    const s = newDeal(1, 3);
    expect(s.phase).toBe('bidding');
    expect(infoSet(s, 0).chienSeen).toEqual([]);
  });

  it('never exposes other seats unplayed cards, from any viewpoint (mid-deal, Garde Sans)', () => {
    const s = playDeal('garde_sans', 22);
    expect(s.tricks.length).toBeGreaterThan(1);
    for (const v of [0, 1, 2, 3]) {
      const json = JSON.stringify(infoSet(s, v));
      for (const o of [0, 1, 2, 3].filter((x) => x !== v)) {
        for (const c of s.hands[o]) {
          if (!s.poignees.some((p) => p.cards.includes(c))) expect(json, `seat ${v} sees ${c} of seat ${o}`).not.toContain(`"${c}"`);
        }
      }
      for (const c of s.chien) if (!s.hands[v].includes(c)) expect(json).not.toContain(`"${c}"`);
    }
  });

  it('never exposes other seats unplayed cards or the taker écart, from any viewpoint (mid-deal, Garde)', () => {
    const s = playDeal('garde', 22, 7);
    expect(s.tricks.length).toBeGreaterThan(1);
    expect(s.phase).toBe('play');
    const taker = s.taker as number;
    expect(s.ecart).toHaveLength(6);
    for (const v of [0, 1, 2, 3]) {
      const json = JSON.stringify(infoSet(s, v));
      for (const o of [0, 1, 2, 3].filter((x) => x !== v)) {
        for (const c of s.hands[o]) {
          const allowed = s.chien.includes(c) || s.poignees.some((p) => p.cards.includes(c));
          if (!allowed) expect(json, `seat ${v} sees ${c} of seat ${o}`).not.toContain(`"${c}"`);
        }
      }
      if (v !== taker) {
        // écart cards stay hidden unless publicly shown trumps or visible in the chien
        for (const c of s.ecart) {
          if (!s.shownEcartTrumps.includes(c) && !s.chien.includes(c)) expect(json, `écart ${c} leaked to ${v}`).not.toContain(`"${c}"`);
        }
        expect(infoSet(s, v).myEcart).toEqual([]);
      }
    }
  });

  it('includes the current partial trick with winner null', () => {
    const s = playDeal('garde_sans', 2);
    const t = infoSet(s, 0).tricks;
    expect(t[t.length - 1].winner).toBeNull();
    expect(t[t.length - 1].cards).toHaveLength(2);
  });

  it('does not alias GameState arrays', () => {
    const s = playDeal('garde_sans', 0);
    const i = infoSet(s, 0);
    expect(i.hand).not.toBe(s.hands[0]);
    expect(i.tricks).not.toBe(s.tricks);
  });
});
