import { type CardId, isPetitSec, isTrump, rankOf, sortHand } from './cards';
import { deal } from './deal';
import { ECART_SIZE, ecartRules, validateEcart } from './ecart';
import { type Forbidden, type Played, legalPlays } from './legality';
import { type PoigneeSize, availablePoignees, defaultPoigneeSelection, validatePoignee } from './poignee';
import { makeRng } from './rng';
import { type Contract, type DealScore, scoreDeal } from './scoring';
import { type Side, collectPiles, trickWinner } from './trick';

export type Phase = 'bidding' | 'ecart' | 'announce' | 'play' | 'done' | 'redeal';
export type Bid = Contract | 'passe';

export type Action =
  | { type: 'bid'; seat: number; bid: Bid }
  | { type: 'ecart'; seat: number; cards: CardId[] }
  | { type: 'chelem'; seat: number; announce: boolean }
  | { type: 'poignee'; seat: number; cards: CardId[] | null }
  | { type: 'play'; seat: number; card: CardId };

export interface TrickState {
  leader: number;
  cards: Played[];
  winner: number | null;
}

export interface GameState {
  seed: number;
  dealer: number;
  hands: CardId[][];
  chien: CardId[];
  bids: { seat: number; bid: Bid }[];
  contract: Contract | null;
  taker: number | null;
  ecart: CardId[];
  shownEcartTrumps: CardId[];
  chelemAnnounced: boolean;
  poignees: { seat: number; cards: CardId[]; size: PoigneeSize }[];
  poigneeDecided: boolean[];
  tricks: TrickState[];
  turn: number;
  phase: Phase;
  redealReason?: 'all-pass' | 'petit-sec';
  score?: DealScore;
}

export class IllegalAction extends Error {
  forbidden?: Forbidden;
  constructor(message: string, forbidden?: Forbidden) {
    super(message);
    this.name = 'IllegalAction';
    this.forbidden = forbidden;
  }
}

const CONTRACT_ORDER: readonly Contract[] = ['prise', 'garde', 'garde_sans', 'garde_contre'];
const TRICKS = 18;

export function newDeal(seed: number, dealer: number): GameState {
  const { hands, chien } = deal(makeRng(seed), dealer);
  const petitSec = hands.some(isPetitSec);
  return {
    seed,
    dealer,
    hands: hands.map(sortHand),
    chien,
    bids: [],
    contract: null,
    taker: null,
    ecart: [],
    shownEcartTrumps: [],
    chelemAnnounced: false,
    poignees: [],
    poigneeDecided: [false, false, false, false],
    tricks: [],
    turn: (dealer + 1) % 4,
    phase: petitSec ? 'redeal' : 'bidding',
    ...(petitSec ? { redealReason: 'petit-sec' as const } : {}),
  };
}

export function pendingActor(s: GameState): number | null {
  return s.phase === 'done' || s.phase === 'redeal' ? null : s.turn;
}

const currentTrick = (s: GameState): TrickState => s.tricks[s.tricks.length - 1];
const hasPlayed = (s: GameState, seat: number): boolean => s.tricks.some((t) => t.cards.some((p) => p.seat === seat));

/** True when `seat` must still declare (or decline) a poignée before its first card. */
export function poigneePending(s: GameState, seat: number): boolean {
  return !s.poigneeDecided[seat] && !hasPlayed(s, seat) && availablePoignees(s.hands[seat]).length > 0;
}

function highestBid(s: GameState): number {
  return s.bids.reduce((m, b) => (b.bid === 'passe' ? m : Math.max(m, CONTRACT_ORDER.indexOf(b.bid))), -1);
}

/**
 * Legal actions. Bids and plays are exhaustive. For the écart only ONE valid choice is returned
 * (enough for automated play-outs); the UI and strategies build their own écart and `apply` validates it.
 */
export function legalActions(s: GameState): Action[] {
  const seat = pendingActor(s);
  if (seat === null) return [];
  switch (s.phase) {
    case 'bidding': {
      const top = highestBid(s);
      const bids: Bid[] = ['passe', ...CONTRACT_ORDER.filter((_, i) => i > top)];
      return bids.map((bid) => ({ type: 'bid', seat, bid }));
    }
    case 'ecart':
      return [{ type: 'ecart', seat, cards: defaultEcart(s.hands[seat]) }];
    case 'announce':
      return [false, true].map((announce) => ({ type: 'chelem', seat, announce }));
    case 'play': {
      const hand = s.hands[seat];
      if (poigneePending(s, seat)) {
        return [
          { type: 'poignee', seat, cards: null },
          ...availablePoignees(hand).map((size): Action => ({ type: 'poignee', seat, cards: defaultPoigneeSelection(hand, size) })),
        ];
      }
      return legalPlays(hand, currentTrick(s).cards).legal.map((card) => ({ type: 'play', seat, card }));
    }
    default:
      return [];
  }
}

/** First valid écart: allowed non-trump cards first, then the lowest allowed trumps. */
function defaultEcart(hand24: CardId[]): CardId[] {
  const { allowed } = ecartRules(hand24);
  const ok = hand24.filter((c) => allowed.has(c));
  const plain = ok.filter((c) => !isTrump(c));
  const trumps = ok.filter(isTrump).sort((a, b) => rankOf(a) - rankOf(b));
  const chosen = [...plain, ...trumps].slice(0, ECART_SIZE);
  if (!validateEcart(hand24, chosen).ok) throw new Error('Aucun écart valide trouvé');
  return chosen;
}

/**
 * Chelem in progress on the last trick (announced, or the taker's side won tricks 1-17) and the
 * taker plays the Excuse there: the Excuse wins it, stays with the taker, and Petit au bout moves to trick 17.
 */
function takerExcuseEndsChelem(s: GameState, lastCards: Played[]): boolean {
  const taker = s.taker as number;
  if (!lastCards.some((p) => p.card === 'EX' && p.seat === taker)) return false;
  return s.chelemAnnounced || s.tricks.slice(0, TRICKS - 1).every((t) => t.winner === taker);
}

/** Piles of the finished deal, chien and écart included. */
export function finalPiles(s: GameState): { taker: CardId[]; defense: CardId[]; excuseAdjust: { taker: number; defense: number } } {
  const piles = collectPiles(
    s.tricks.map((t) => ({ cards: t.cards, winner: t.winner as number })),
    s.taker as number,
    { chelemAnnounced: s.chelemAnnounced || takerExcuseEndsChelem(s, s.tricks[TRICKS - 1].cards) },
  );
  switch (s.contract) {
    case 'prise':
    case 'garde':
      piles.taker.push(...s.ecart);
      break;
    case 'garde_sans':
      piles.taker.push(...s.chien);
      break;
    case 'garde_contre':
      piles.defense.push(...s.chien);
      break;
  }
  return piles;
}

export function apply(s: GameState, a: Action): GameState {
  if (s.phase === 'done' || s.phase === 'redeal') throw new IllegalAction('La donne est terminée.');
  if (a.seat !== s.turn) throw new IllegalAction("Ce n'est pas votre tour.");
  switch (a.type) {
    case 'bid':
      return applyBid(s, a);
    case 'ecart':
      return applyEcart(s, a);
    case 'chelem':
      return applyChelem(s, a);
    case 'poignee':
      return applyPoignee(s, a);
    case 'play':
      return applyPlay(s, a);
  }
}

function wrongPhase(): never {
  throw new IllegalAction("Cette action n'est pas possible à ce stade.");
}

function applyBid(s: GameState, a: Extract<Action, { type: 'bid' }>): GameState {
  if (s.phase !== 'bidding') wrongPhase();
  if (a.bid !== 'passe' && CONTRACT_ORDER.indexOf(a.bid) <= highestBid(s)) {
    throw new IllegalAction('Votre annonce doit être supérieure à la précédente.');
  }
  const bids = [...s.bids, { seat: a.seat, bid: a.bid }];
  if (bids.length < 4) return { ...s, bids, turn: (s.turn + 1) % 4 };

  const winner = [...bids].reverse().find((b) => b.bid !== 'passe');
  if (!winner) return { ...s, bids, phase: 'redeal', redealReason: 'all-pass' };
  const contract = winner.bid as Contract;
  const taker = winner.seat;
  if (contract === 'prise' || contract === 'garde') {
    const hands = s.hands.map((h, i) => (i === taker ? sortHand([...h, ...s.chien]) : h));
    return { ...s, bids, contract, taker, hands, phase: 'ecart', turn: taker };
  }
  return { ...s, bids, contract, taker, phase: 'announce', turn: taker };
}

function applyEcart(s: GameState, a: Extract<Action, { type: 'ecart' }>): GameState {
  if (s.phase !== 'ecart') wrongPhase();
  const hand = s.hands[a.seat];
  const v = validateEcart(hand, a.cards);
  if (!v.ok) throw new IllegalAction(v.error ?? 'Écart invalide.');
  const hands = s.hands.map((h, i) => (i === a.seat ? h.filter((c) => !a.cards.includes(c)) : h));
  return { ...s, hands, ecart: [...a.cards], shownEcartTrumps: v.shownTrumps, phase: 'announce', turn: a.seat };
}

function applyChelem(s: GameState, a: Extract<Action, { type: 'chelem' }>): GameState {
  if (s.phase !== 'announce') wrongPhase();
  const leader = a.announce ? (s.taker as number) : (s.dealer + 1) % 4;
  return {
    ...s,
    chelemAnnounced: a.announce,
    tricks: [{ leader, cards: [], winner: null }],
    phase: 'play',
    turn: leader,
  };
}

function applyPoignee(s: GameState, a: Extract<Action, { type: 'poignee' }>): GameState {
  if (s.phase !== 'play') wrongPhase();
  if (!poigneePending(s, a.seat)) throw new IllegalAction("Vous ne pouvez plus déclarer de poignée.");
  const poigneeDecided = s.poigneeDecided.map((d, i) => d || i === a.seat);
  if (a.cards === null) return { ...s, poigneeDecided };
  const v = validatePoignee(s.hands[a.seat], a.cards);
  if (!v.ok || !v.size) throw new IllegalAction(v.error ?? 'Poignée invalide.');
  return { ...s, poigneeDecided, poignees: [...s.poignees, { seat: a.seat, cards: [...a.cards], size: v.size }] };
}

function applyPlay(s: GameState, a: Extract<Action, { type: 'play' }>): GameState {
  if (s.phase !== 'play') wrongPhase();
  if (poigneePending(s, a.seat)) throw new IllegalAction('Déclarez ou refusez votre poignée avant de jouer.');
  const hand = s.hands[a.seat];
  if (!hand.includes(a.card)) throw new IllegalAction('Cette carte n\'est pas dans votre main.');
  const trick = currentTrick(s);
  const { forbidden } = legalPlays(hand, trick.cards);
  if (forbidden[a.card]) throw new IllegalAction(forbidden[a.card].message, forbidden[a.card]);

  const hands = s.hands.map((h, i) => (i === a.seat ? h.filter((c) => c !== a.card) : h));
  const cards = [...trick.cards, { seat: a.seat, card: a.card }];
  const idx = s.tricks.length - 1;
  if (cards.length < 4) {
    const tricks = [...s.tricks.slice(0, idx), { ...trick, cards }];
    return { ...s, hands, tricks, turn: (s.turn + 1) % 4 };
  }

  // Trick complete. Chelem announced + taker's Excuse on the last trick: the Excuse wins.
  const excuseWins = idx === TRICKS - 1 && takerExcuseEndsChelem(s, cards);
  const winner = trickWinner(cards, { excuseWins });
  const done = { ...trick, cards, winner };
  const tricks = [...s.tricks.slice(0, idx), done];
  if (idx < TRICKS - 1) {
    return { ...s, hands, tricks: [...tricks, { leader: winner, cards: [], winner: null }], turn: winner };
  }
  const ended: GameState = { ...s, hands, tricks, turn: winner, phase: 'done' };
  return { ...ended, score: computeScore(ended) };
}

function computeScore(s: GameState): DealScore {
  const taker = s.taker as number;
  const side = (seat: number | null): Side => (seat === taker ? 'taker' : 'defense');
  const piles = finalPiles(s);

  // Petit au bout: last trick, or trick 17 when the taker's Excuse ended a chelem.
  const lastCards = s.tricks[TRICKS - 1].cards;
  const excuseEnd = takerExcuseEndsChelem(s, lastCards);
  const petitTrick = s.tricks[excuseEnd ? TRICKS - 2 : TRICKS - 1];
  const petitAuBout = petitTrick.cards.some((p) => p.card === 'T01') ? side(petitTrick.winner) : null;

  const takerWins = s.tricks.filter((t) => t.winner === taker).length;
  const madeBy: Side | null = takerWins === TRICKS ? 'taker' : takerWins === 0 ? 'defense' : null;

  return scoreDeal({
    contract: s.contract as Contract,
    taker,
    takerPile: piles.taker,
    excuseAdjust: piles.excuseAdjust.taker,
    petitAuBout,
    poignees: s.poignees.map(({ seat, size }) => ({ seat, size })),
    chelem: { announced: s.chelemAnnounced, madeBy },
  });
}
