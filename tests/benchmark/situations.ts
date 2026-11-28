import { type CardId, type Suit, isTrump, points, rankOf, suitOf } from '../../src/engine/cards';
import type { Action, Bid } from '../../src/engine/game';
import type { Contract } from '../../src/engine/scoring';
import type { InfoSet } from '../../src/knowledge/infoset';
import { buildInfo } from '../strategy/helpers';
import { STRONG, WEAK } from '../strategy/hands';

// Reference situations for the advice benchmark (Task 23): one per KB heuristic with a clear correct answer.
// `build` returns the deciding seat's InfoSet (decide() reads nothing else; the seat is `info.seat`).
// `expect` is the card to play, the bid to make, or a predicate on the chosen action.
// `confidence` is the KB tag of the heuristic the situation tests: 'sourced' ones must pass.
// Play situations: the taker is seat 0 unless `taker` says otherwise; seats play in order (s + 1) % 4.

export interface Situation {
  id: string;
  kb: string;
  confidence: 'sourced' | 'own' | 'disputed';
  build: () => InfoSet;
  expect: CardId | Bid | ((a: Action) => boolean);
  note: string;
}

const base = (seat: number, hand: CardId[]): InfoSet => ({
  seat, dealer: 3, hand: [...hand], contract: null, taker: null, bids: [], chienSeen: [], myEcart: [],
  shownEcartTrumps: [], poignees: [], chelemAnnounced: false, tricks: [], phase: 'bidding',
});

/** Bidding: dealer 3, seat 0 speaks first; `earlier` are the bids of seats 0.. before me. */
const bidding = (hand: CardId[], earlier: Bid[] = []): InfoSet => ({
  ...base(earlier.length, hand), bids: earlier.map((bid, seat) => ({ seat, bid })),
});

/** Écart: seat 0 took `contract` and holds its 18 cards plus the 6 of the chien (shown to all). */
const ecart = (hand24: CardId[], contract: Contract = 'garde'): InfoSet => ({
  ...base(0, hand24), contract, taker: 0, phase: 'ecart', chienSeen: hand24.slice(18),
  bids: [{ seat: 0, bid: contract }, { seat: 1, bid: 'passe' }, { seat: 2, bid: 'passe' }, { seat: 3, bid: 'passe' }],
});

/** First card of the deal for `seat` (seat 0 took a Garde), with the poignée still to declare. */
const poigneeTime = (hand: CardId[], seat = 0): InfoSet => ({
  ...buildInfo({ seat, taker: 0, hand }), poigneePending: true,
  bids: [{ seat: 0, bid: 'garde' }, { seat: 1, bid: 'passe' }, { seat: 2, bid: 'passe' }, { seat: 3, bid: 'passe' }],
});

const play = (a: Action): CardId | null => (a.type === 'play' ? a.card : null);
const suitPlayed = (s: Suit) => (a: Action) => { const c = play(a); return c !== null && c !== 'EX' && suitOf(c) === s; };
const notCard = (...cs: CardId[]) => (a: Action) => { const c = play(a); return c !== null && !cs.includes(c); };
const oneOf = (...cs: CardId[]) => (a: Action) => { const c = play(a); return c !== null && cs.includes(c); };
const trumpLead = (a: Action) => { const c = play(a); return c !== null && isTrump(c); };
const ecartWith = (test: (cards: CardId[]) => boolean) => (a: Action) => a.type === 'ecart' && test(a.cards);
const bidIn = (...bids: Bid[]) => (a: Action) => a.type === 'bid' && bids.includes(a.bid);

// ---- hands ----

// 8 trumps (21, 19, 17), Excuse, Roi-Dame + 3 de Cœur, Roi de Pique: about 60 points.
const GARDE_HAND = ['T21', 'T19', 'T17', 'T14', 'T12', 'T09', 'T06', 'T03', 'EX', 'H14', 'H13', 'H10', 'H07', 'H04', 'S14', 'S05', 'D06', 'C03'];
// 52 points, close to Garde (bidding.test.ts NEAR_GARDE).
const NEAR_GARDE = ['T21', 'T15', 'T12', 'T09', 'T05', 'T02', 'EX', 'S14', 'S13', 'S10', 'S06', 'S04', 'H14', 'H03', 'D02', 'D05', 'C03', 'C07'];
// The Petit 4th: Garde-level count, but the Petit is a liability.
const PETIT4 = ['T21', 'T20', 'T01', 'T04', 'EX', 'S14', 'S13', 'S12', 'S11', 'S10', 'S09', 'H14', 'H13', 'D14', 'D13', 'C14', 'C02', 'C03'];
// Two oudlers and nothing else.
const TWO_BOUTS = ['T21', 'EX', 'T05', 'T08', 'T11', 'S03', 'S06', 'S09', 'H02', 'H05', 'H08', 'H10', 'D03', 'D07', 'D09', 'C04', 'C06', 'C08'];
// 36 points: just under the Prise.
const BORDERLINE = ['T21', 'T16', 'T12', 'T09', 'T05', 'T02', 'S14', 'S10', 'S06', 'S04', 'S02', 'H05', 'H03', 'D11', 'D05', 'C07', 'C04', 'C02'];
// 11 trumps incl. the Petit, Roi-Dame de Cœur, Roi de Pique (announce.test.ts ELEVEN).
const ELEVEN = ['T21', 'T20', 'T19', 'T17', 'T15', 'T13', 'T10', 'T08', 'T05', 'T03', 'T01', 'EX', 'H14', 'H13', 'H07', 'S14', 'S05', 'D04'];
// 10 small trumps, no honours.
const WEAK10 = ['T01', 'T02', 'T03', 'T04', 'T05', 'T06', 'T07', 'T08', 'T09', 'T10', 'S02', 'S03', 'H02', 'H05', 'D03', 'D06', 'C02', 'C04'];

// Défausse: every Pique, Cœur and Carreau but one; nothing left over.
const outside16 = ['T02', 'T03', 'T04', 'T05', 'T06', 'T07', 'T08', 'T09', 'T10', 'T11', 'T12', 'T13', 'T14', 'T15', 'T16', 'T17'];
// 6 trumps and the Excuse, two Piques: a second void would be possible.
const SIX_TRUMPS_24 = ['T21', 'T16', 'T12', 'T09', 'T05', 'T02', 'EX', 'H14', 'H13', 'H10', 'H06', 'H04',
  'D14', 'D11', 'D09', 'D05', 'D02', 'C12', 'C10', 'C07', 'C04', 'C01', 'S08', 'S03'];
/** Side suits left empty once `ecart` is removed from `hand24`. */
const voidsAfter = (hand24: CardId[], ecart: CardId[]) =>
  (['S', 'H', 'D', 'C'] as Suit[]).filter((s) => !hand24.some((c) => c !== 'EX' && !isTrump(c) && suitOf(c) === s && !ecart.includes(c))).length;

const tricksOf = (cards: CardId[], leader = 0) => Array.from({ length: cards.length / 4 }, (_, i) =>
  cards.slice(i * 4, i * 4 + 4).map((card, j) => ({ seat: (leader + j) % 4, card })));

export const SITUATIONS: Situation[] = [
  // ---------------- bidding (KB §2) ----------------
  {
    id: 'bid-weak-pass', kb: 'BID-01', confidence: 'sourced', expect: 'passe',
    build: () => bidding(WEAK),
    note: 'Scale A well under 40: pass.',
  },
  {
    id: 'bid-garde', kb: 'BID-15', confidence: 'sourced', expect: 'garde',
    build: () => bidding(GARDE_HAND),
    note: '8 trumps with the 21 and a 5-card Cœur headed by Roi-Dame: a classic Garde, not a Sans (no sure shape).',
  },
  {
    id: 'bid-petit4', kb: 'MIS-02', confidence: 'sourced', expect: bidIn('passe', 'prise'),
    build: () => bidding(PETIT4),
    note: 'Petit 4th: never a Garde counting on the chien (BID-05).',
  },
  {
    id: 'bid-two-bouts', kb: 'MIS-01', confidence: 'sourced', expect: 'passe',
    build: () => bidding(TWO_BOUTS),
    note: 'Two oudlers alone do not make a Prise.',
  },
  {
    id: 'bid-overcall', kb: 'BID-16', confidence: 'own', expect: 'passe',
    build: () => bidding(GARDE_HAND, ['garde']),
    note: 'A Garde-level hand after an earlier Garde: no real Sans, pass.',
  },
  {
    id: 'bid-last-after-passes', kb: 'BID-17', confidence: 'own', expect: 'prise',
    build: () => bidding(BORDERLINE, ['passe', 'passe', 'passe']),
    note: 'Borderline hand, three passes before me: take rather than redeal.',
  },
  {
    id: 'bid-near-garde', kb: 'BID-02', confidence: 'disputed', expect: 'garde',
    build: () => bidding(NEAR_GARDE),
    note: 'Close to Garde strength: Garde rather than a half-paying Prise.',
  },

  // ---------------- écart (KB §3.1) ----------------
  {
    id: 'ecart-void', kb: 'ECA-02', confidence: 'sourced',
    expect: ecartWith((cs) => cs.includes('S07') && cs.includes('S03')),
    build: () => ecart(['T21', 'T20', 'T18', 'T15', 'T12', 'T10', 'T08', 'T05', 'T02', 'EX', 'S07', 'S03',
      'H14', 'H10', 'H06', 'H04', 'D14', 'D12', 'D09', 'D05', 'D02', 'C10', 'C08', 'C04']),
    note: '9 trumps: void the 2-card dead Pique.',
  },
  {
    id: 'ecart-no-void-6-trumps', kb: 'ECA-03', confidence: 'sourced',
    expect: ecartWith((cs) => voidsAfter(SIX_TRUMPS_24, cs) <= 1),
    build: () => ecart(SIX_TRUMPS_24),
    note: 'Fewer than 8 trumps and no very solid long suit: never two voids (ECA-03); even one is risky.',
  },
  {
    id: 'ecart-long-suit', kb: 'ECA-05', confidence: 'sourced',
    expect: ecartWith((cs) => !cs.some((c) => suitOf(c) === 'D')),
    build: () => ecart(['T20', 'T18', 'T15', 'T13', 'T11', 'T08', 'T06', 'T04', 'D13', 'D12', 'D11', 'D08', 'D06', 'D03',
      'S14', 'S09', 'S04', 'H10', 'H07', 'H05', 'H02', 'C09', 'C05', 'C02']),
    note: 'Keep the 6-card Carreau whole, Cavalier and Valet included.',
  },
  {
    id: 'ecart-fragile-dame', kb: 'ECA-07', confidence: 'sourced',
    expect: ecartWith((cs) => cs.includes('C13')),
    build: () => ecart(['T21', 'T19', 'T16', 'T14', 'T11', 'T09', 'T07', 'T03', 'S14', 'S12', 'S10', 'S08', 'S05',
      'H14', 'H09', 'H06', 'D10', 'D07', 'D04', 'D02', 'C13', 'H03', 'S02', 'D01']),
    note: 'A singleton Dame without her Roi would be captured: bank her points.',
  },
  {
    id: 'ecart-mariage', kb: 'ECA-06', confidence: 'sourced',
    expect: ecartWith((cs) => !cs.includes('C13') && !cs.includes('C12')),
    build: () => ecart(['T21', 'T19', 'T16', 'T14', 'T11', 'T09', 'T07', 'T03', 'C13', 'C12', 'C06', 'S10', 'S08', 'S05',
      'H14', 'H09', 'H06', 'H03', 'D10', 'D07', 'D04', 'D02', 'S02', 'D01']),
    note: 'Dame-Cavalier without the Roi: two tricks once the Roi falls, keep them.',
  },
  {
    id: 'ecart-long-over-mariage', kb: 'ECA-05', confidence: 'sourced',
    expect: ecartWith((cs) => !cs.some((c) => suitOf(c) === 'S')),
    build: () => ecart(['T21', 'T19', 'T17', 'T15', 'T13', 'T11', 'T09', 'T07', 'T05', 'EX', 'S12', 'S11', 'S09', 'S07', 'S05', 'S03',
      'H13', 'H12', 'H02', 'D06', 'D04', 'D02', 'C14', 'C05']),
    note: 'A 6-card Pique and a Dame-Cavalier de Cœur: the long suit stays whole first (ECA-05 over ECA-06).',
  },
  {
    id: 'ecart-king-queen', kb: 'ECA-10', confidence: 'sourced',
    expect: ecartWith((cs) => !cs.includes('H13')),
    build: () => ecart(['T21', 'T19', 'T14', 'T11', 'T09', 'T06', 'T03', 'H14', 'H13', 'H04',
      'S10', 'S08', 'S05', 'S02', 'D11', 'D09', 'D06', 'D03', 'D01', 'C12', 'C07', 'C06', 'C03', 'C01']),
    note: 'Keep the Dame next to her Roi in a short suit.',
  },

  // ---------------- announcements (KB TKR-16/17, MIS-14) ----------------
  {
    id: 'poignee-solid', kb: 'TKR-16', confidence: 'sourced',
    expect: (a) => a.type === 'poignee' && a.cards !== null && !a.cards.includes('T01'),
    build: () => poigneeTime(ELEVEN),
    note: '11 trumps on a solid Garde: show 10, keeping the Petit hidden.',
  },
  {
    id: 'poignee-doubtful', kb: 'MIS-14', confidence: 'sourced',
    expect: (a) => a.type === 'poignee' && a.cards === null,
    build: () => poigneeTime(WEAK10),
    note: '10 small trumps on a doubtful contract: the bonus goes to the winner, do not show.',
  },
  {
    id: 'poignee-defender', kb: 'MIS-14', confidence: 'sourced',
    expect: (a) => a.type === 'poignee' && a.cards === null,
    build: () => poigneeTime(ELEVEN, 1),
    note: 'A defender with 11 trumps: the taker usually wins, do not show.',
  },
  {
    id: 'chelem-loser', kb: 'TKR-17', confidence: 'sourced',
    expect: (a) => a.type === 'chelem' && !a.announce,
    build: () => ({ ...base(0, STRONG), contract: 'garde', taker: 0, phase: 'announce' }),
    note: 'Strong but with possible losers: no chelem.',
  },

  // ---------------- taker card play (KB §3.2, §5, §7) ----------------
  {
    id: 'taker-petit-ruff', kb: 'TKR-14', confidence: 'own', expect: 'T01',
    build: () => buildInfo({ hand: ['T01', 'T07', 'T12', 'H03', 'H08', 'D04', 'D09', 'C05'], trick: [{ seat: 1, card: 'S05' }, { seat: 2, card: 'S09' }, { seat: 3, card: 'S11' }], emptyTricks: 3 }),
    note: 'Petit with 3 trumps, last to play, void in Pique: ruff with the Petit.',
  },
  {
    id: 'taker-petit-no-risky-ruff', kb: 'TKR-14', confidence: 'own', expect: notCard('T01'),
    build: () => buildInfo({ hand: ['T01', 'T07', 'T12', 'H03', 'H08', 'D04', 'D09'], trick: [{ seat: 2, card: 'S05' }, { seat: 3, card: 'S09' }], emptyTricks: 3 }),
    note: 'A defender still plays after me and may over-ruff: not the Petit.',
  },
  {
    id: 'taker-excuse-free', kb: 'TKR-12', confidence: 'sourced', expect: 'EX',
    build: () => buildInfo({ hand: ['EX', 'H13', 'H11', 'T03', 'T06', 'S04'], trick: [{ seat: 2, card: 'H14' }, { seat: 3, card: 'H04' }], emptyTricks: 2 }),
    note: 'Cannot win, following would cost the Dame or the Cavalier: play the Excuse.',
  },
  {
    id: 'taker-petit-au-bout', kb: 'TKR-13', confidence: 'sourced', expect: notCard('T01'),
    build: () => buildInfo({
      hand: ['T01', 'T21', 'H14', 'H13'], completed: tricksOf(outside16), emptyTricks: 10,
      chienSeen: ['T18', 'T19', 'T20', 'EX', 'S01', 'S02'],
    }),
    note: 'The defence has no trump left: keep the Petit for the last trick.',
  },
  {
    id: 'taker-cash-petit', kb: 'MIS-06', confidence: 'sourced', expect: 'T01',
    build: () => buildInfo({
      hand: ['T01', 'T16', 'T18', 'T19', 'T20'], emptyTricks: 13,
      trick: [{ seat: 1, card: 'H05' }, { seat: 2, card: 'H09' }, { seat: 3, card: 'H11' }],
    }),
    note: 'Trick 14, last to play, void: cash the Petit now rather than chase Petit au bout.',
  },
  {
    id: 'taker-no-trump-draw-weak', kb: 'TKR-05', confidence: 'sourced', expect: (a) => !trumpLead(a),
    build: () => buildInfo({ hand: ['T20', 'T15', 'T08', 'T04', 'H14', 'H11', 'H07', 'H05', 'H03', 'D06', 'C08'], emptyTricks: 2 }),
    note: '4 trumps against many: purge losers / run the long suit, do not draw trumps.',
  },
  {
    id: 'taker-long-suit', kb: 'TKR-03', confidence: 'sourced', expect: suitPlayed('H'),
    build: () => buildInfo({ hand: ['T20', 'T15', 'T08', 'T04', 'H14', 'H11', 'H07', 'H05', 'H03', 'D06', 'C08'], emptyTricks: 2 }),
    note: 'Medium trumps and a 5-card Cœur: lead the long suit.',
  },
  {
    id: 'taker-draw-trumps', kb: 'TKR-01', confidence: 'sourced', expect: trumpLead,
    build: () => buildInfo({
      hand: ['T21', 'T20', 'T19', 'T18', 'T16', 'T14', 'T12', 'T10', 'T08', 'T05', 'S14', 'S13', 'S05', 'H14', 'H06', 'D14', 'D03', 'C14'],
      chienSeen: ['T03', 'S02', 'H02', 'D02', 'C02', 'C03'], myEcart: ['S02', 'H02', 'D02', 'C02', 'C03', 'S01'],
    }),
    note: '10 trumps, a Roi in every suit: draw trumps.',
  },
  {
    id: 'taker-unprotected-suit', kb: 'TKR-07', confidence: 'sourced', expect: (a) => !trumpLead(a),
    build: () => buildInfo({ hand: ['T21', 'T20', 'T19', 'T18', 'T17', 'T15', 'T12', 'T10', 'T07', 'T04', 'S14', 'S10', 'H14', 'H05', 'D14', 'C09', 'C06', 'C03'] }),
    note: 'Strong trumps but Trèfle is not held: purge it before drawing trumps.',
  },
  {
    id: 'taker-singleton-king', kb: 'TKR-08', confidence: 'sourced', expect: notCard('D14'),
    build: () => buildInfo({ hand: ['T19', 'T16', 'T13', 'T11', 'T08', 'T06', 'T03', 'D14', 'S11', 'S08', 'S06', 'S04', 'S02', 'H09', 'H05', 'C07', 'C04', 'C02'] }),
    note: 'A singleton Roi is an entry: do not lead it.',
  },
  {
    id: 'taker-chelem-excuse', kb: 'TKR-18', confidence: 'sourced', expect: notCard('EX'),
    build: () => buildInfo({ hand: ['EX', 'T21', 'S14'], emptyTricks: 15, chelemAnnounced: true }),
    note: 'Announced chelem: the Excuse is kept for the last trick, where it wins.',
  },
  {
    id: 'taker-close', kb: 'GEN-10', confidence: 'own', expect: oneOf('T21', 'T20', 'T19'),
    build: () => buildInfo({
      hand: ['T21', 'T20', 'T19', 'S14'], emptyTricks: 9,
      completed: tricksOf(['T01', 'T02', 'T03', 'T04', 'T05', 'T06', 'T07', 'T08', 'T09', 'T10', 'T11', 'T12', 'T13', 'T14', 'T15', 'T16', 'T17', 'EX', 'H02', 'H03']),
    }),
    note: 'Master trumps ≥ trumps out and the Roi is master: draw the last trump, then everything is yours.',
  },
  {
    id: 'taker-last-cheapest-win', kb: 'GEN-05', confidence: 'own', expect: 'T12',
    build: () => buildInfo({ hand: ['T12', 'T15', 'T21', 'S03', 'S07', 'D02', 'C04'], trick: [{ seat: 1, card: 'H02' }, { seat: 2, card: 'H05' }, { seat: 3, card: 'T10' }], emptyTricks: 5 }),
    note: 'Last to play: the smallest trump that wins.',
  },
  {
    id: 'taker-last-excuse', kb: 'MIS-05', confidence: 'sourced', expect: 'EX',
    build: () => buildInfo({ seat: 2, taker: 0, hand: ['EX', 'T05'], emptyTricks: 16, trick: [{ seat: 3, card: 'H04' }, { seat: 0, card: 'H12' }, { seat: 1, card: 'H09' }] }),
    note: 'Two cards left: play the Excuse now, at the last trick it would change sides.',
  },
  {
    id: 'taker-king-into-void', kb: 'GEN-01', confidence: 'sourced', expect: notCard('S14'),
    build: () => buildInfo({
      hand: ['S14', 'S03', 'T15', 'T18', 'H05'], emptyTricks: 4,
      completed: [[{ seat: 0, card: 'S01' }, { seat: 1, card: 'T02' }, { seat: 2, card: 'S06' }, { seat: 3, card: 'S08' }]],
    }),
    note: 'My right-hand opponent has shown a Pique void: do not lead the Roi into his ruff.',
  },
  {
    id: 'taker-cheap-ruff', kb: 'GEN-05', confidence: 'own', expect: 'T02',
    build: () => buildInfo({ hand: ['T18', 'T16', 'T06', 'T02', 'H11', 'H09', 'C13', 'C08'], trick: [{ seat: 2, card: 'D04' }, { seat: 3, card: 'D03' }], emptyTricks: 7 }),
    note: 'Must ruff a 1-point trick with a defender still to play: ruff small.',
  },
  {
    id: 'taker-undertrump', kb: 'GEN-05', confidence: 'own', expect: 'T03',
    build: () => buildInfo({ hand: ['T03', 'T08', 'H05', 'D07'], trick: [{ seat: 1, card: 'S05' }, { seat: 2, card: 'T20' }, { seat: 3, card: 'S08' }], emptyTricks: 6 }),
    note: 'Must trump under the 20 (pisser): the smallest trump.',
  },

  // ---------------- defence (KB §4, §5, §7) ----------------
  {
    id: 'def-charge', kb: 'DEF-47', confidence: 'sourced', expect: 'H14',
    build: () => buildInfo({ seat: 0, taker: 1, emptyTricks: 3, hand: ['H14', 'H03', 'EX', 'S05', 'S08', 'D07', 'C04', 'T06'], trick: [{ seat: 1, card: 'H07' }, { seat: 2, card: 'T19' }, { seat: 3, card: 'H02' }] }),
    note: 'Partner ruffed after the taker: the trick is safe, charge the Roi.',
  },
  {
    id: 'def-no-early-charge', kb: 'MIS-10', confidence: 'sourced', expect: 'H03',
    build: () => buildInfo({ seat: 0, taker: 1, emptyTricks: 2, hand: ['H14', 'H03', 'S05', 'S08', 'D07', 'C04', 'T06', 'T11'], trick: [{ seat: 2, card: 'H10' }, { seat: 3, card: 'H04' }] }),
    note: 'The taker plays after me: no Roi on a trick he may take; follow low.',
  },
  {
    id: 'def-petit-slip', kb: 'DEF-55', confidence: 'sourced', expect: 'T01',
    build: () => buildInfo({
      seat: 0, taker: 1, emptyTricks: 2,
      completed: [[{ seat: 1, card: 'S01' }, { seat: 2, card: 'S03' }, { seat: 3, card: 'T21' }, { seat: 0, card: 'S04' }]],
      hand: ['T01', 'T06', 'T09', 'H03', 'H08', 'D04', 'D09', 'S10'], trick: [{ seat: 2, card: 'C05' }, { seat: 3, card: 'T20' }],
    }),
    note: 'Partner ruffs with the 20, the 21 has fallen: slip the Petit under it.',
  },
  {
    id: 'def-petit-not-under-weak', kb: 'DEF-55', confidence: 'sourced', expect: notCard('T01'),
    build: () => buildInfo({ seat: 0, taker: 1, emptyTricks: 3, hand: ['T01', 'T06', 'T09', 'H03', 'H08', 'D04', 'D09', 'S10'], trick: [{ seat: 2, card: 'C05' }, { seat: 3, card: 'T12' }] }),
    note: 'Partner\'s 12 may be over-ruffed by the taker behind me: keep the Petit.',
  },
  {
    id: 'def-no-trump-lead', kb: 'MIS-08', confidence: 'sourced', expect: (a) => !trumpLead(a),
    build: () => buildInfo({ seat: 0, taker: 1, hand: ['T15', 'T10', 'T07', 'T05', 'S08', 'S06', 'H09', 'H04', 'D10', 'D08', 'C07', 'C04'] }),
    note: 'No 19, 20 or 21: a trump lead could drop a partner\'s Petit.',
  },
  {
    id: 'def-wrong-seat', kb: 'MIS-07', confidence: 'sourced', expect: (a) => !suitPlayed('S')(a),
    build: () => buildInfo({ seat: 0, taker: 3, hand: ['S08', 'S05', 'S02', 'H14', 'H09', 'D07', 'D04', 'C10', 'C06', 'T04', 'T08', 'T13', 'T17'] }),
    note: 'Fond: do not open Pique, where you hold no honour; the Roi de Cœur suit is a better lead.',
  },
  {
    id: 'def-taker-suit', kb: 'MIS-09', confidence: 'sourced', expect: (a) => !suitPlayed('D')(a),
    build: () => buildInfo({
      seat: 0, taker: 1, emptyTricks: 1,
      completed: [
        [{ seat: 1, card: 'D06' }, { seat: 2, card: 'D02' }, { seat: 3, card: 'D04' }, { seat: 0, card: 'D03' }],
        [{ seat: 2, card: 'C14' }, { seat: 3, card: 'C02' }, { seat: 0, card: 'C04' }, { seat: 1, card: 'C06' }],
      ],
      hand: ['T07', 'T11', 'T15', 'D09', 'D05', 'H09', 'H04', 'C08', 'C03', 'S10', 'S08', 'S06'],
    }),
    note: 'The taker led Carreau: his long suit, do not return it.',
  },
  {
    id: 'def-honour-unopened', kb: 'MIS-11', confidence: 'sourced', expect: notCard('S13'),
    build: () => buildInfo({ seat: 0, taker: 1, emptyTricks: 2, hand: ['S13', 'S08', 'S05', 'H12', 'D14', 'D03'], trick: [{ seat: 1, card: 'C05' }, { seat: 2, card: 'C14' }, { seat: 3, card: 'C02' }] }),
    note: 'Nobody has played Pique: do not discard the Dame third, it may still make a trick.',
  },
  {
    id: 'def-discard-not-partner-suit', kb: 'MIS-12', confidence: 'sourced', expect: (a) => !suitPlayed('C')(a),
    build: () => buildInfo({
      seat: 0, taker: 1, emptyTricks: 1,
      completed: [[{ seat: 1, card: 'H05' }, { seat: 2, card: 'C04' }, { seat: 3, card: 'H07' }, { seat: 0, card: 'H09' }]],
      hand: ['S09', 'S03', 'C08', 'C06', 'C02', 'H10', 'H04', 'H02'], trick: [{ seat: 1, card: 'D10' }, { seat: 2, card: 'D07' }, { seat: 3, card: 'D02' }],
    }),
    note: 'A partner already discarded Trèfle: keep yours, discard another suit.',
  },
  {
    id: 'def-overruff-minimum', kb: 'MIS-13', confidence: 'sourced', expect: 'T13',
    build: () => buildInfo({ seat: 0, taker: 1, emptyTricks: 2, hand: ['T13', 'T18', 'T21', 'EX', 'H05', 'D07', 'C04'], trick: [{ seat: 1, card: 'S05' }, { seat: 2, card: 'T10' }, { seat: 3, card: 'S08' }] }),
    note: 'Forced over a partner\'s ruff after the taker played: spend the least.',
  },
  {
    id: 'def-chien-king', kb: 'MIS-15', confidence: 'sourced', expect: (a) => !suitPlayed('H')(a),
    build: () => buildInfo({ seat: 0, taker: 1, chienSeen: ['H14', 'S02', 'S05', 'S07', 'D03', 'C06'], hand: ['H10', 'H06', 'S10', 'S09', 'D08', 'D04', 'C09', 'C04', 'T04', 'T10'] }),
    note: 'The Roi de Cœur was in the chien: do not lead Cœur into it.',
  },
  {
    id: 'def-king-on-taker-lead', kb: 'MIS-17', confidence: 'sourced', expect: notCard('H14'),
    build: () => buildInfo({ seat: 0, taker: 3, emptyTricks: 2, hand: ['H14', 'H06', 'H03', 'S05', 'D07', 'C04', 'T06'], trick: [{ seat: 3, card: 'H05' }] }),
    note: 'The taker leads his suit to drop my Roi: keep it.',
  },
  {
    id: 'def-into-void-with-petit', kb: 'MIS-18', confidence: 'sourced', expect: suitPlayed('H'),
    build: () => buildInfo({
      seat: 0, taker: 1, emptyTricks: 1,
      completed: [[{ seat: 2, card: 'H05' }, { seat: 3, card: 'H09' }, { seat: 0, card: 'H03' }, { seat: 1, card: 'T04' }]],
      hand: ['T01', 'T06', 'T09', 'H08', 'H02', 'S09', 'S04', 'D06', 'C10'],
    }),
    note: 'Holding the Petit, make the taker ruff (DEF-23/57) rather than hide behind it.',
  },
  {
    id: 'def-void-lead', kb: 'DEF-23', confidence: 'sourced', expect: 'H02',
    build: () => buildInfo({
      seat: 0, taker: 1, emptyTricks: 1,
      completed: [[{ seat: 2, card: 'H05' }, { seat: 3, card: 'H09' }, { seat: 0, card: 'H03' }, { seat: 1, card: 'T04' }]],
      hand: ['H13', 'H08', 'H02', 'S09', 'S04', 'D06', 'C10', 'T09', 'T13'],
    }),
    note: 'The taker is void in Cœur: lead a small Cœur into his ruff.',
  },
  {
    id: 'def-king-second', kb: 'DEF-11', confidence: 'sourced', expect: 'D14',
    build: () => buildInfo({ seat: 0, taker: 1, hand: ['D14', 'D05', 'S08', 'S06', 'S03', 'H09', 'H07', 'H04', 'C10', 'C07', 'C02', 'T03', 'T06', 'T10', 'T14'] }),
    note: 'Roi second: lead the Roi, it wins before the taker can ruff.',
  },
  {
    id: 'def-singleton', kb: 'DEF-13', confidence: 'sourced', expect: notCard('H06'),
    build: () => buildInfo({ seat: 0, taker: 1, hand: ['H06', 'S14', 'S09', 'S04', 'S02', 'D10', 'D07', 'D03', 'C09', 'C05', 'C02', 'T03', 'T07', 'T12'] }),
    note: 'Do not lead a singleton.',
  },
  {
    id: 'def-excuse-stop', kb: 'DEF-34', confidence: 'sourced', expect: 'EX',
    build: () => buildInfo({ seat: 0, taker: 1, emptyTricks: 2, hand: ['EX', 'T01', 'T04', 'T12', 'S05', 'H07', 'D09', 'C03'], trick: [{ seat: 3, card: 'T07' }] }),
    note: 'First defence trump lead, I hold the Petit with few trumps: the Excuse says "stop trumps".',
  },
  {
    id: 'def-doubleton-signal', kb: 'DEF-33', confidence: 'sourced', expect: 'S09',
    build: () => buildInfo({ seat: 0, taker: 1, emptyTricks: 2, hand: ['S09', 'S03', 'H05', 'D07', 'C04', 'T06'], trick: [{ seat: 2, card: 'S12' }, { seat: 3, card: 'S04' }] }),
    note: 'Low doubleton in a defence suit: high card first.',
  },
  {
    id: 'def-devant-big-trump', kb: 'DEF-25', confidence: 'sourced', expect: 'T18',
    build: () => buildInfo({ seat: 0, taker: 1, emptyTricks: 2, hand: ['T11', 'T15', 'T18', 'H05', 'D07', 'C04', 'S09'], trick: [{ seat: 2, card: 'T06' }, { seat: 3, card: 'T09' }] }),
    note: 'Fond led trumps: devant plays his biggest trump.',
  },
  {
    id: 'def-early-ruff', kb: 'DEF-28', confidence: 'sourced', expect: 'T13',
    build: () => buildInfo({ seat: 0, taker: 1, emptyTricks: 2, hand: ['T03', 'T13', 'T19', 'H05', 'C04', 'S09'], trick: [{ seat: 2, card: 'D05' }, { seat: 3, card: 'D09' }] }),
    note: 'Early ruff in front of the taker: an intermediate trump.',
  },
  {
    id: 'def-hunt', kb: 'DEF-60', confidence: 'sourced', expect: trumpLead,
    build: () => buildInfo({
      seat: 0, taker: 1, chienSeen: ['S01', 'S02', 'H05', 'D03', 'C06', 'C09'],
      hand: ['T20', 'T15', 'T10', 'T07', 'T05', 'T03', 'S08', 'S06', 'H09', 'H04', 'D10', 'D08', 'C07', 'C04', 'C02', 'S11', 'H11', 'D11'],
    }),
    note: 'No trump in the chien and I hold the 20: hunt the Petit.',
  },
  {
    id: 'def-poignee-no-trump', kb: 'DEF-61', confidence: 'sourced', expect: (a) => !trumpLead(a),
    build: () => buildInfo({
      seat: 0, taker: 1, emptyTricks: 1,
      poignees: [{ seat: 1, size: 'simple', cards: ['T21', 'T20', 'T19', 'T18', 'T17', 'T16', 'T14', 'T12', 'T11', 'T02'] }],
      hand: ['EX', 'T09', 'T04', 'S10', 'S06', 'H08', 'D07', 'C05', 'C03'],
    }),
    note: 'The taker showed 10 trumps: stop leading trumps.',
  },
  {
    id: 'def-excuse-early', kb: 'DEF-70', confidence: 'sourced', expect: 'EX',
    build: () => buildInfo({ seat: 0, taker: 3, emptyTricks: 1, hand: ['EX', 'S05', 'S03', 'H06', 'D09', 'T04'], trick: [{ seat: 3, card: 'S14' }] }),
    note: 'The taker wins with a master Roi: show the Excuse early.',
  },
  {
    id: 'def-excuse-not-wasted', kb: 'DEF-71', confidence: 'sourced', expect: notCard('EX'),
    build: () => buildInfo({ seat: 0, taker: 1, emptyTricks: 3, hand: ['H14', 'H03', 'EX', 'S05', 'S08', 'D07', 'C04', 'T06'], trick: [{ seat: 1, card: 'H07' }, { seat: 2, card: 'T19' }, { seat: 3, card: 'H02' }] }),
    note: 'The defence surely wins: the Excuse would be wasted.',
  },
  {
    id: 'def-cash-21', kb: 'DEF-59', confidence: 'sourced', expect: 'T21',
    build: () => buildInfo({ seat: 0, taker: 2, hand: ['T21', 'T09', 'T04', 'S10', 'S06', 'H08', 'H07', 'D07', 'D05', 'C05', 'C03'] }),
    note: 'The 21 with no other big trump and no Petit: cash it early for a partner\'s Petit.',
  },
  {
    id: 'def-weak-short-lead', kb: 'DEF-10', confidence: 'sourced', expect: suitPlayed('C'),
    build: () => buildInfo({ seat: 0, taker: 3, hand: ['C07', 'C04', 'H12', 'H09', 'H03', 'S11', 'S06', 'S04', 'D10', 'D08', 'D05', 'D02', 'T02', 'T05', 'T09', 'T13', 'EX'] }),
    note: 'Weak hand: open the short Trèfle, not a long suit.',
  },
  {
    id: 'def-weak-dame-cavalier', kb: 'DEF-10', confidence: 'own', expect: 'S13',
    build: () => buildInfo({ seat: 0, taker: 1, hand: ['S13', 'S12', 'H10', 'H08', 'H06', 'H03', 'D09', 'D07', 'D04', 'C10', 'C08', 'C05', 'C02', 'T03', 'T06', 'T09', 'T12'] }),
    note: 'Weak hand with a Dame-Cavalier doubleton: KB DEF-10 names it as the lead (Dame first); our ruling over DEF-13.',
  },
  {
    id: 'def-devant-opens', kb: 'DEF-18', confidence: 'disputed', expect: (a) => { const c = play(a); return c !== null && !isTrump(c) && c !== 'EX' && rankOf(c) <= 10; },
    build: () => buildInfo({ seat: 0, taker: 1, hand: ['S09', 'S06', 'S03', 'H10', 'H07', 'H04', 'D08', 'D05', 'D02', 'C09', 'C06', 'C03', 'T04', 'T08', 'T12'] }),
    note: 'Devant opens a new suit with a small card.',
  },
  {
    id: 'def-discard-shortest', kb: 'DEF-45', confidence: 'sourced', expect: 'S03',
    build: () => buildInfo({ seat: 0, taker: 1, emptyTricks: 3, hand: ['S09', 'S03', 'C08', 'C06', 'C02', 'H10', 'H04', 'H02'], trick: [{ seat: 1, card: 'D10' }, { seat: 2, card: 'D07' }, { seat: 3, card: 'D02' }] }),
    note: 'Nothing to charge, no guard to keep: discard from the shortest suit.',
  },
  {
    id: 'def-master-no-trumps', kb: 'GEN-02', confidence: 'own', expect: 'S12',
    build: () => buildInfo({
      seat: 0, taker: 1, emptyTricks: 10,
      completed: [
        [{ seat: 1, card: 'S14' }, { seat: 2, card: 'S13' }, { seat: 3, card: 'S01' }, { seat: 0, card: 'S02' }],
        [{ seat: 2, card: 'T05' }, { seat: 3, card: 'T06' }, { seat: 0, card: 'T07' }, { seat: 1, card: 'H02' }],
      ],
      hand: ['S12', 'H04', 'D05', 'C03', 'C02', 'H03'],
    }),
    note: 'The taker discarded on a trump lead (no trump left) and the Roi and Dame have fallen: the Cavalier is a sure trick.',
  },
  {
    id: 'def-follow-low-under-partner', kb: 'GEN-06', confidence: 'sourced',
    expect: (a) => suitPlayed('S')(a) && play(a) !== null && points(play(a)!) === 0.5,
    build: () => buildInfo({ seat: 0, taker: 1, emptyTricks: 4, hand: ['S10', 'S07', 'S02', 'H07', 'D08', 'C05', 'T06'], trick: [{ seat: 3, card: 'S12' }] }),
    note: 'Partner leads, the taker plays after me: no point in front of the taker (any small Pique; the coach picks the 2).',
  },
  {
    id: 'def-pisser-under-partner', kb: 'GEN-05', confidence: 'own', expect: 'T03',
    build: () => buildInfo({ seat: 0, taker: 1, emptyTricks: 6, hand: ['T03', 'T09', 'H05', 'C04'], trick: [{ seat: 1, card: 'T07' }, { seat: 2, card: 'T20' }, { seat: 3, card: 'T05' }] }),
    note: 'Partner wins the taker\'s trump lead with the 20: play the smallest trump under it.',
  },
];
