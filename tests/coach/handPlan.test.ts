import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardId } from '../../src/engine/cards';
import { type GameState, apply, newDeal } from '../../src/engine/game';
import type { Contract } from '../../src/engine/scoring';
import { type InfoSet, infoSet } from '../../src/knowledge/infoset';
import { bidGuide, handPlan } from '../../src/coach/coach';
import { HEURISTICS } from '../../src/strategy/heuristics';
import '../../src/strategy/heuristics/all';
import type { Reason } from '../../src/strategy/types';
import { STRONG, WEAK } from '../strategy/hands';

/** KB ids: bold headings `**XXX-nn`, template ids T1–T10 / D1–D9 and MIS-xx table rows. */
function kbIds(): Set<string> {
  const kb = readFileSync(new URL('../../docs/research/strategy-knowledge-base.md', import.meta.url), 'utf8');
  const ids = new Set<string>();
  for (const m of kb.matchAll(/\*\*([A-Z]{2,4}-\d{2})/g)) ids.add(m[1]);
  for (const m of kb.matchAll(/^\| (MIS-\d{2}|T\d{1,2}|D\d) \|/gm)) ids.add(m[1]);
  return ids;
}
const KB_IDS = kbIds();

function bidding(hand: CardId[], bids: InfoSet['bids'] = []): InfoSet {
  return {
    seat: bids.length, dealer: 3, hand, contract: null, taker: null, bids, chienSeen: [], myEcart: [], shownEcartTrumps: [],
    poignees: [], chelemAnnounced: false, tricks: [], phase: 'bidding',
  };
}

/** Seat 0 in play: taker 0 (after the écart) or defender against taker 1. */
function playing(hand: CardId[], opts: { taker?: number; contract?: Contract; chien?: CardId[]; poignees?: InfoSet['poignees'] } = {}): InfoSet {
  const taker = opts.taker ?? 0;
  const contract = opts.contract ?? 'garde';
  return {
    seat: 0, dealer: 3, hand, contract, taker, bids: [{ seat: 0, bid: taker === 0 ? contract : 'passe' }],
    chienSeen: opts.chien ?? [], myEcart: taker === 0 && (contract === 'prise' || contract === 'garde') ? ['S02', 'S03', 'H02', 'H03', 'D02', 'D03'] : [],
    shownEcartTrumps: [], poignees: opts.poignees ?? [], chelemAnnounced: false, tricks: [{ leader: 0, cards: [], winner: null }], phase: 'play',
  };
}

// Petit with 3 other trumps (4 in all), a few honours.
const PETIT4 = ['T01', 'T07', 'T12', 'T15', 'S14', 'S09', 'S05', 'S03', 'H13', 'H08', 'H04', 'D11', 'D07', 'D05', 'D02', 'C10', 'C06', 'C02'];
// Three oudlers, 9 trumps, no suit of 5 cards (3-3-2-1).
const THREE_BOUTS = ['T21', 'T01', 'EX', 'T18', 'T14', 'T11', 'T09', 'T06', 'T04', 'T03', 'S13', 'S07', 'S04', 'H12', 'H06', 'H03', 'D08', 'C05'];
// Taker with 7 trumps (incl. 21), long Cœur.
const LONG_HEART = ['T21', 'T17', 'T13', 'T10', 'T08', 'T05', 'T02', 'H14', 'H13', 'H10', 'H08', 'H06', 'H04', 'S14', 'S07', 'C12', 'C09', 'C04'];
// Defender without the Petit.
const DEF_HAND = ['T20', 'T16', 'T11', 'T08', 'T03', 'S14', 'S12', 'S06', 'H09', 'H05', 'H02', 'D13', 'D10', 'D04', 'C14', 'C08', 'C07', 'C03'];

const allText = (p: ReturnType<typeof handPlan>) => [p.title, ...p.plan].join(' ');

describe('handPlan', () => {
  it('a Petit with 4 trumps: D3 or T7, and the plan talks about the Petit', () => {
    const p = handPlan(bidding(PETIT4));
    expect(['D3', 'T7']).toContain(p.profile);
    expect(allText(p)).toMatch(/Petit/);
    expect(handPlan(playing(PETIT4, { taker: 1 })).profile).toBe('D3');
    expect(handPlan(playing(PETIT4, { taker: 0, contract: 'garde_sans' })).profile).toBe('T7');
  });

  it('three oudlers with 9 trumps and no long suit is T6', () => {
    const p = handPlan(playing(THREE_BOUTS));
    expect(p.profile).toBe('T6');
    expect(p.reasons.map((r) => r.id)).toContain('ECA-11');
    expect(allText(p)).toMatch(/36/);
  });

  it('before the auction it gives both outlooks, a bid, and 2–4 concrete bullets', () => {
    for (const hand of [PETIT4, THREE_BOUTS, LONG_HEART, DEF_HAND, STRONG, WEAK]) {
      const p = handPlan(bidding(hand));
      expect(p.plan.length).toBeGreaterThanOrEqual(2);
      expect(p.plan.length).toBeLessThanOrEqual(4);
      expect(p.plan.some((b) => b.startsWith('Si vous prenez'))).toBe(true);
      expect(p.plan.some((b) => b.startsWith('En défense'))).toBe(true);
      expect(p.strength.points).toBeGreaterThan(0);
      expect(p.strength.lines.reduce((s, l) => s + l.pts, 0)).toBe(p.strength.points);
    }
    const strong = handPlan(bidding(STRONG));
    expect(strong.profile).toMatch(/^T/);
    expect(handPlan(bidding(WEAK)).profile).toMatch(/^D/);
  });

  it('the taker plan names the long suit', () => {
    const p = handPlan(playing(LONG_HEART));
    expect(p.profile).toBe('T3');
    expect(allText(p)).toMatch(/Cœur/);
    expect(p.plan.length).toBeGreaterThanOrEqual(2);
    expect(p.plan.length).toBeLessThanOrEqual(4);
    expect(p.plan.some((b) => /^(Si vous prenez|En défense)/.test(b))).toBe(false);
  });

  it('after the chien a defender reads it: D9 with 3 trumps, D8 with none', () => {
    const d9 = handPlan(playing(DEF_HAND, { taker: 1, chien: ['T19', 'T09', 'T04', 'S02', 'H11', 'D01'] }));
    expect(d9.profile).toBe('D9');
    expect(allText(d9)).toMatch(/poignée/);
    const d8 = handPlan(playing(DEF_HAND, { taker: 1, chien: ['S02', 'S03', 'H11', 'D01', 'D02', 'C01'] }));
    expect(d8.profile).toBe('D8');
    expect(allText(d8)).toMatch(/Petit/);
  });

  it('a taker poignée makes the defence plan D7', () => {
    const poignee = { seat: 1, size: 'simple' as const, cards: ['T21', 'T19', 'T18', 'T17', 'T15', 'T14', 'T13', 'T12', 'T10', 'T09'] };
    expect(handPlan(playing(DEF_HAND, { taker: 1, contract: 'garde_sans', poignees: [poignee] })).profile).toBe('D7');
  });
});

describe('bidGuide', () => {
  it('has a row per bid with multiplier, chien handling, stake and verdict', () => {
    const g = bidGuide(bidding(LONG_HEART));
    expect(g.rows.map((r) => r.bid)).toEqual(['passe', 'prise', 'garde', 'garde_sans', 'garde_contre']);
    const garde = g.rows[2];
    expect(garde.mult).toBe(2);
    expect(garde.chien).toBe('Le chien est montré puis vous écartez 6 cartes.');
    expect(g.rows[3].chien).toBe('Le chien vous revient sans être vu.');
    expect(g.rows[4].chien).toBe('Le chien va à la défense.');
    expect(garde.stake).toBe('Mise minimale : 25 × 2 = 50 points par adversaire, Petit au bout : 10 × 2 = 20 points.');
    expect(garde.vsPrevious).not.toBe('');
    for (const r of g.rows) expect(['recommandé', 'limite', 'déconseillé', 'impossible']).toContain(r.verdict);
  });

  it('shows BID-02 as a policy note, not as points', () => {
    // 52 points, close to Garde.
    const near = ['T21', 'T15', 'T12', 'T09', 'T05', 'T02', 'EX', 'S14', 'S13', 'S10', 'S06', 'S04', 'H14', 'H03', 'D02', 'D05', 'C03', 'C07'];
    const garde = bidGuide(bidding(near)).rows[2];
    expect(garde.policyNote).toBe('Conseil : préférez la Garde quand vous êtes proche du seuil (règle discutée).');
    expect(garde.adjustments.some((a) => a.id === 'BID-02')).toBe(false);
    expect(garde.counted).toBe(garde.score + garde.adjustments.reduce((s, a) => s + a.points, 0));
    expect(garde.counted).toBeLessThan(garde.threshold);
    expect(garde.reasons.some((r) => r.id === 'BID-02')).toBe(false);
    expect(bidGuide(bidding(LONG_HEART)).rows[1].policyNote).toBeNull();
  });
});

describe('coach reason ids exist in the knowledge base', () => {
  it('parses the KB', () => {
    expect(KB_IDS.has('BID-01')).toBe(true);
    expect(KB_IDS.has('T6')).toBe(true);
    expect(KB_IDS.has('D9')).toBe(true);
    expect(KB_IDS.has('MIS-02')).toBe(true);
  });

  it('every numbered id from handPlan, bidGuide and the heuristic registry is in the KB', () => {
    const hands = [PETIT4, THREE_BOUTS, LONG_HEART, DEF_HAND, STRONG, WEAK];
    const reasons: Reason[] = [];
    const infos: InfoSet[] = [];
    for (const h of hands) {
      infos.push(bidding(h), bidding(h, [{ seat: 0, bid: 'prise' }]), playing(h), playing(h, { taker: 1 }), playing(h, { contract: 'garde_sans' }));
      infos.push(playing(h, { taker: 1, chien: ['T19', 'T09', 'T04', 'S02', 'H11', 'D01'] }), playing(h, { taker: 1, chien: ['S02', 'S03', 'H11', 'D01', 'D02', 'C01'] }));
    }
    for (const info of infos) {
      const p = handPlan(info);
      expect(KB_IDS.has(p.profile)).toBe(true);
      reasons.push(...p.reasons);
      if (info.phase === 'bidding') for (const r of bidGuide(info).rows) reasons.push(...r.reasons, ...r.adjustments.map((a) => ({ id: a.id }) as Reason));
    }
    const ids = new Set([...reasons.map((r) => r.id), ...HEURISTICS.map((h) => h.id)]);
    const numbered = [...ids].filter((id) => /^[A-Z]{2,4}-\d{2}$/.test(id));
    expect(numbered.length).toBeGreaterThan(20);
    expect(numbered.filter((id) => !KB_IDS.has(id))).toEqual([]);
  });
});

describe('hidden information', () => {
  /** Swaps one card between seats 1 and 2: seat 0 cannot tell the two deals apart. */
  function swapOpponents(s: GameState): GameState {
    const a = s.hands[1][0];
    const b = s.hands[2][0];
    const swap = (h: CardId[]) => h.map((c) => (c === a ? b : c === b ? a : c));
    return { ...s, hands: s.hands.map((h, i) => (i === 1 || i === 2 ? swap(h) : h)) };
  }

  it('handPlan and bidGuide only read the InfoSet', () => {
    let seed = 7;
    let s = newDeal(seed, 3);
    while (s.phase === 'redeal') s = newDeal(++seed, 3);
    const checkAt = (st: GameState) => {
      const st2 = swapOpponents(st);
      expect(st2.hands[1]).not.toEqual(st.hands[1]);
      expect(handPlan(infoSet(st2, 0))).toEqual(handPlan(infoSet(st, 0)));
      if (st.phase === 'bidding') expect(bidGuide(infoSet(st2, 0))).toEqual(bidGuide(infoSet(st, 0)));
    };
    checkAt(s);
    // Seat 1 takes a Garde Sans (the chien stays hidden), the others pass: seat 0 defends.
    s = apply(s, { type: 'bid', seat: 0, bid: 'passe' });
    s = apply(s, { type: 'bid', seat: 1, bid: 'garde_sans' });
    s = apply(s, { type: 'bid', seat: 2, bid: 'passe' });
    s = apply(s, { type: 'bid', seat: 3, bid: 'passe' });
    checkAt(s);
  });
});
