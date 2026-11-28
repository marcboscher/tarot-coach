import type { DecisionRecord, Match } from '../app/match';
import { isKing, isTrump, points, suitOf } from '../engine/cards';
import type { Action, GameState, Phase } from '../engine/game';
import { ledSuit } from '../engine/legality';
import { contractLabel } from '../engine/scoring';
import { capitalize, cardList, withArticle } from '../strategy/fr';
import type { Reason } from '../strategy/types';

// End-of-deal review: the decisions where the human did not follow the coach, and what it cost
// when the finished deal shows it.

export const NO_DEVIATION = 'Aucune décision contraire au conseil. Bien joué !';

/** A difference smaller than this share of the best score is not worth reviewing. */
const GAP_SHARE = 0.1;
const MAX_WHY = 2;
const VALUABLE = 4.5;

export interface ReviewItem {
  phase: Phase;
  trickNo?: number;
  played: Action;
  advised: Action;
  why: Reason[];
  /** What the deviation visibly cost, only when the finished deal shows it. */
  cost?: string;
  /** The human took this action back ("Annuler mon dernier coup"). */
  undone: boolean;
}

export interface Review {
  items: ReviewItem[];
  summary: string;
}

/** Same decision: plays by card, bids by bid, écarts as sets of cards, poignées by size (or none), chelem by choice. */
export function sameAction(a: Action, b: Action): boolean {
  switch (a.type) {
    case 'play':
      return b.type === 'play' && a.card === b.card;
    case 'bid':
      return b.type === 'bid' && a.bid === b.bid;
    case 'ecart':
      return b.type === 'ecart' && a.cards.length === b.cards.length && a.cards.every((c) => b.cards.includes(c));
    case 'poignee':
      return b.type === 'poignee' && (a.cards?.length ?? 0) === (b.cards?.length ?? 0);
    case 'chelem':
      return b.type === 'chelem' && a.announce === b.announce;
  }
}

/** An écart differing from the advice by a single card is a trivial difference, not reviewed. */
const ECART_MIN_DIFF = 2;

/**
 * The human's action differs from the advice by more than 10% of the best score (no scores: differs at all).
 * Écarts count only when at least ECART_MIN_DIFF cards differ.
 */
export function deviates(d: DecisionRecord): boolean {
  if (sameAction(d.humanAction, d.coachAction)) return false;
  const h = d.humanAction;
  const c = d.coachAction;
  if (h.type === 'ecart' && c.type === 'ecart' && h.cards.filter((x) => !c.cards.includes(x)).length < ECART_MIN_DIFF) return false;
  if (d.coachScore === undefined || d.humanScore === undefined) return true;
  return d.coachScore - d.humanScore > GAP_SHARE * Math.max(1, Math.abs(d.coachScore));
}

/** Decisions of deal `dealIndex` (the current deal included) where the human went against the coach. */
export function reviewDeal(m: Match, dealIndex: number): Review {
  const isCurrent = dealIndex === m.deals.length;
  const seed = isCurrent ? m.current.seed : m.deals[dealIndex]?.seed;
  const finished = isCurrent && m.current.phase === 'done' ? m.current : null;
  const items = m.decisions
    .filter((d) => d.dealIndex === dealIndex && (d.dealSeed === undefined || d.dealSeed === seed) && deviates(d))
    .map((d): ReviewItem => {
      const trickNo = d.trickNo ?? (finished && !d.undone ? trickOf(finished, d.humanAction) : undefined);
      const cost = finished && !d.undone && trickNo !== undefined ? costOf(finished, d.humanAction, trickNo) : undefined;
      return {
        phase: d.phase,
        ...(trickNo !== undefined ? { trickNo } : {}),
        played: d.humanAction,
        advised: d.coachAction,
        why: d.coachReasons.slice(0, MAX_WHY),
        ...(cost ? { cost } : {}),
        undone: d.undone,
      };
    });
  const n = items.length;
  return { items, summary: n === 0 ? NO_DEVIATION : `${n} décision${n > 1 ? 's' : ''} contraire${n > 1 ? 's' : ''} au conseil.` };
}

/** Trick (1-based) where the human played this card, for older records without `trickNo`. */
function trickOf(s: GameState, a: Action): number | undefined {
  if (a.type !== 'play') return undefined;
  const i = s.tricks.findIndex((t) => t.cards.some((p) => p.seat === 0 && p.card === a.card));
  return i < 0 ? undefined : i + 1;
}

/**
 * A valuable card of the human's (king, oudler but the Excuse) won by the other side in that trick:
 * "le Roi de Cœur coupé par le preneur au pli 5", "le Petit pris par la défense au pli 12".
 */
function costOf(s: GameState, a: Action, trickNo: number): string | undefined {
  if (a.type !== 'play' || s.taker === null || a.card === 'EX' || points(a.card) < VALUABLE) return undefined;
  const t = s.tricks[trickNo - 1];
  if (!t || t.winner === null || !t.cards.some((p) => p.seat === 0 && p.card === a.card)) return undefined;
  const humanIsTaker = s.taker === 0;
  const winnerIsTaker = t.winner === s.taker;
  if (winnerIsTaker === humanIsTaker) return undefined;
  const by = winnerIsTaker ? 'le preneur' : 'la défense';
  const winning = t.cards.find((p) => p.seat === t.winner)!.card;
  // "Coupé" only when the King's suit was led and a trump won; a King discarded on another lead is "pris".
  const trumped = isKing(a.card) && ledSuit(t.cards) === suitOf(a.card) && isTrump(winning);
  const verb = trumped ? 'coupé' : 'pris';
  return `${capitalize(withArticle(a.card))} ${verb} par ${by} au pli ${trickNo}`;
}

/** "Vous avez joué le 7 de Pique — le coach conseillait le Roi de Cœur", "(annulé)" when taken back. */
export function reviewLine(item: ReviewItem): string {
  return `${played(item.played)} — le coach conseillait ${advised(item.advised)}${item.undone ? ' (annulé)' : ''}`;
}

function played(a: Action): string {
  switch (a.type) {
    case 'play':
      return `Vous avez joué ${withArticle(a.card)}`;
    case 'bid':
      return `Vous avez annoncé ${bidText(a.bid)}`;
    case 'ecart':
      return `Vous avez écarté ${cardList(a.cards)}`;
    case 'chelem':
      return a.announce ? 'Vous avez annoncé le chelem' : "Vous n'avez pas annoncé de chelem";
    case 'poignee':
      return a.cards ? `Vous avez montré une poignée de ${a.cards.length} atouts` : "Vous n'avez pas montré de poignée";
  }
}

function advised(a: Action): string {
  switch (a.type) {
    case 'play':
      return withArticle(a.card);
    case 'bid':
      return bidText(a.bid);
    case 'ecart':
      return `d'écarter ${cardList(a.cards)}`;
    case 'chelem':
      return a.announce ? "d'annoncer le chelem" : 'de ne pas annoncer de chelem';
    case 'poignee':
      return a.cards ? `une poignée de ${a.cards.length} atouts` : 'de ne pas montrer de poignée';
  }
}

function bidText(bid: Extract<Action, { type: 'bid' }>['bid']): string {
  return bid === 'passe' ? 'Passe' : contractLabel(bid);
}

/** Where the decision sits in the deal: "Pli 5", "Enchères", "Écart"... */
export function itemPlace(item: ReviewItem): string {
  if (item.trickNo !== undefined && (item.played.type === 'play' || item.played.type === 'poignee')) {
    return item.played.type === 'poignee' ? `Poignée (pli ${item.trickNo})` : `Pli ${item.trickNo}`;
  }
  return PLACE[item.played.type];
}

const PLACE: Record<Action['type'], string> = { bid: 'Enchères', ecart: 'Écart', chelem: 'Chelem', poignee: 'Poignée', play: 'Jeu de la carte' };
