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
    if (s.phase === 'bidding') expect(infoSet(s, 0).chienSeen).toEqual([]);
  });

  it('never exposes other seats unplayed cards (mid-deal, Garde Sans)', () => {
    const s = playDeal('garde_sans', 22);
    expect(s.tricks.length).toBeGreaterThan(1);
    const json = JSON.stringify(infoSet(s, 0));
    for (const seat of [1, 2, 3]) {
      for (const c of s.hands[seat]) {
        const shown = s.poignees.some((p) => p.cards.includes(c));
        if (!shown) expect(json).not.toContain(`"${c}"`);
      }
    }
    // the unrevealed chien is not exposed either
    for (const c of s.chien) if (!s.hands[0].includes(c)) expect(json).not.toContain(`"${c}"`);
  });

  it('never exposes other seats unplayed cards (mid-deal, Garde) except the public chien', () => {
    const s = playDeal('garde', 22, 7);
    const json = JSON.stringify(infoSet(s, 0));
    for (const seat of [1, 2, 3]) {
      for (const c of s.hands[seat]) {
        const allowed = s.chien.includes(c) || s.poignees.some((p) => p.cards.includes(c));
        if (!allowed) expect(json).not.toContain(`"${c}"`);
      }
    }
    if (s.taker !== 0) for (const c of s.ecart) if (!s.shownEcartTrumps.includes(c)) expect(json).not.toContain(`"${c}"`);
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
