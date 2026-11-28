import { describe, expect, it } from 'vitest';
import type { CardId } from '../../src/engine/cards';
import { validatePoignee } from '../../src/engine/poignee';
import type { Contract } from '../../src/engine/scoring';
import type { InfoSet } from '../../src/knowledge/infoset';
import { chelemAdvice, poigneeAdvice } from '../../src/strategy/announce';
import { STRONG } from './hands';

// Seat 0 took; `seat` is the viewer. Announce phase, before the first card.
function info(hand: CardId[], seat = 0, contract: Contract = 'garde'): InfoSet {
  return {
    seat,
    dealer: 3,
    hand,
    contract,
    taker: 0,
    bids: [{ seat: 0, bid: contract }, { seat: 1, bid: 'passe' }, { seat: 2, bid: 'passe' }, { seat: 3, bid: 'passe' }],
    chienSeen: [],
    myEcart: [],
    shownEcartTrumps: [],
    poignees: [],
    chelemAnnounced: false,
    tricks: [],
    phase: 'announce',
  };
}

// 11 trumps incl. the Petit, Roi-Dame de Cœur, Roi de Pique.
const ELEVEN = ['T21', 'T20', 'T19', 'T17', 'T15', 'T13', 'T10', 'T08', 'T05', 'T03', 'T01', 'EX', 'H14', 'H13', 'H07', 'S14', 'S05', 'D04'];
// 10 small trumps, no honours: a poignée on a doubtful contract.
const WEAK10 = ['T01', 'T02', 'T03', 'T04', 'T05', 'T06', 'T07', 'T08', 'T09', 'T10', 'S02', 'S03', 'H02', 'H05', 'D03', 'D06', 'C02', 'C04'];
// 15 top trumps + Excuse, Roi-Dame de Cœur: no possible loser.
const SLAM = ['T21', 'T20', 'T19', 'T18', 'T17', 'T16', 'T15', 'T14', 'T13', 'T12', 'T11', 'T10', 'T09', 'T08', 'T07', 'EX', 'H14', 'H13'];

describe('poigneeAdvice', () => {
  it('declares a simple poignée with 10 trumps on a strong Garde, with valid cards', () => {
    const a = poigneeAdvice(info(STRONG));
    expect(a.declare).toBe(true);
    expect(a.size).toBe('simple');
    expect(a.cards).toHaveLength(10);
    expect(validatePoignee(STRONG, a.cards!).ok).toBe(true);
    expect(a.reasons.some((r) => r.id === 'TKR-16' && r.weight > 0)).toBe(true);
  });

  it('hides the Petit when there are spare trumps (11 trumps incl. T01 → 10 shown without T01)', () => {
    const a = poigneeAdvice(info(ELEVEN));
    expect(a.declare).toBe(true);
    expect(a.cards).toHaveLength(10);
    expect(a.cards).not.toContain('T01');
    expect(a.cards).not.toContain('EX');
    expect(validatePoignee(ELEVEN, a.cards!).ok).toBe(true);
    expect(a.reasons.some((r) => r.text.includes('Petit'))).toBe(true);
  });

  it('shows the Petit only when it is needed to reach the count, and says so', () => {
    const a = poigneeAdvice(info(STRONG));
    expect(a.cards).toContain('T01');
    expect(a.reasons.some((r) => r.text.includes('Petit'))).toBe(true);
  });

  it('does not declare on a doubtful contract (MIS-14)', () => {
    const a = poigneeAdvice(info(WEAK10));
    expect(a.declare).toBe(false);
    expect(a.cards).toBeUndefined();
    expect(a.reasons.some((r) => r.id === 'MIS-14')).toBe(true);
  });

  it('judges the contract on the adjusted count, as the bid advice does (no long suit: BID-04)', () => {
    // 57 points on the Scale A count, but no 5-card suit (−2): 55 for a Garde threshold of 56.
    const hand = ['T21', 'T10', 'T09', 'T08', 'T07', 'T06', 'T05', 'T04', 'T03', 'T02', 'EX', 'S14', 'S13', 'S12', 'H14', 'H03', 'D05', 'C06'];
    const a = poigneeAdvice(info(hand));
    expect(a.declare).toBe(false);
    expect(a.reasons.find((r) => r.id === 'MIS-14')!.text).toMatch(/57 points \(55 après ajustements\) pour un seuil de 56/);
  });

  it('a defender with 11 trumps does not declare; with 13 he does', () => {
    expect(poigneeAdvice(info(ELEVEN, 1)).declare).toBe(false);
    const thirteen = ['T21', 'T20', 'T19', 'T18', 'T17', 'T15', 'T13', 'T11', 'T10', 'T08', 'T05', 'T03', 'T02', 'H14', 'H13', 'S05', 'D04', 'C02'];
    const a = poigneeAdvice(info(thirteen, 1));
    expect(a.declare).toBe(true);
    expect(a.size).toBe('double');
    expect(validatePoignee(thirteen, a.cards!).ok).toBe(true);
  });

  it('no poignée possible below 10 trumps', () => {
    const a = poigneeAdvice(info(['T21', 'T20', 'T19', 'EX', 'H14', 'H13', 'H12', 'H11', 'S14', 'S13', 'S12', 'D14', 'D13', 'D12', 'C14', 'C13', 'C12', 'C11']));
    expect(a.declare).toBe(false);
    expect(a.reasons[0].rule).toBe('regle.poignee');
  });
});

describe('chelemAdvice', () => {
  it('announces a hand with no possible loser, and explains the Excuse rule', () => {
    const a = chelemAdvice(info(SLAM));
    expect(a.announce).toBe(true);
    expect(a.reasons.some((r) => r.id === 'TKR-17' && r.weight > 0)).toBe(true);
    expect(a.reasons.some((r) => r.id === 'TKR-18' && r.text.includes('Excuse'))).toBe(true);
  });

  it('does not announce a strong but imperfect hand, naming a loser', () => {
    const a = chelemAdvice(info(STRONG));
    expect(a.announce).toBe(false);
    const r = a.reasons.find((x) => x.id === 'TKR-17')!;
    expect(r.weight).toBeLessThan(0);
    expect(r.text).toMatch(/Pique|atout/);
  });

  it('a defender never announces', () => {
    expect(chelemAdvice(info(SLAM, 2)).announce).toBe(false);
  });
});
