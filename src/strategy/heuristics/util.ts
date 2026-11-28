import { type CardId, type Suit, SUIT_NAMES, isTrump, points, rankOf, suitOf } from '../../engine/cards';
import { ledSuit } from '../../engine/legality';
import { trickWinner } from '../../engine/trick';
import { withArticle } from '../fr';
import type { Reason } from '../types';
import type { Heuristic, PlayCtx } from './index';

// Facts about the current position shared by the card-play heuristics (taker, general, defence).
// Everything is derived from the PlayCtx (InfoSet + Inferences) only.

export { SUIT_NAMES };

export function reason(h: Pick<Heuristic, 'id' | 'confidence'>, text: string, weight: number): Reason {
  return { id: h.id, text, weight, confidence: h.confidence };
}

/** "1,5 point", "3,5 points" — French decimal comma, singular below 2. */
export function fmtPts(n: number): string {
  return `${String(n).replace('.', ',')} point${n >= 2 ? 's' : ''}`;
}

export function trickPoints(ctx: PlayCtx): number {
  return ctx.trick.reduce((s, p) => s + points(p.card), 0);
}

/** Position of `seat` as seen from me: "votre voisin de droite", "votre vis-à-vis", "votre voisin de gauche". */
export function seatLabel(ctx: PlayCtx, seat: number): string {
  const rel = (seat - ctx.info.seat + 4) % 4;
  return rel === 1 ? 'votre voisin de droite' : rel === 2 ? 'votre vis-à-vis' : rel === 3 ? 'votre voisin de gauche' : 'vous';
}


export function isOpponent(ctx: PlayCtx, seat: number): boolean {
  if (seat === ctx.info.seat) return false;
  return ctx.role === 'taker' || seat === ctx.info.taker;
}

export function opponents(ctx: PlayCtx): number[] {
  return [0, 1, 2, 3].filter((s) => isOpponent(ctx, s));
}

/** Seats still to play after me in the current trick. */
export function behindSeats(ctx: PlayCtx): number[] {
  const out: number[] = [];
  for (let i = 1; i < 4 - ctx.trick.length; i++) out.push((ctx.info.seat + i) % 4);
  return out;
}

/** `seat` may hold the unseen card `c` (not located elsewhere for sure). */
export function couldHold(ctx: PlayCtx, seat: number, c: CardId): boolean {
  if (!ctx.inf.unseen.includes(c)) return false;
  const h = ctx.inf.knownHolders[c];
  return h === undefined || h === seat;
}

/** `seat` may still hold a trump above `rank` (respecting voids and under-trump ceilings). */
export function mayHoldTrumpAbove(ctx: PlayCtx, seat: number, rank: number): boolean {
  if (ctx.inf.voids[seat]?.has('T')) return false;
  const ceiling = ctx.inf.trumpCeiling[seat];
  return ctx.inf.unseen.some((c) => isTrump(c) && rankOf(c) > rank && (ceiling === null || rankOf(c) <= ceiling) && couldHold(ctx, seat, c));
}

export function myTrumps(ctx: PlayCtx): CardId[] {
  return ctx.info.hand.filter(isTrump);
}

/** No unseen card of the same suit (or no unseen higher trump) outranks `card`. */
export function isMaster(ctx: PlayCtx, card: CardId): boolean {
  if (card === 'EX') return false;
  const s = suitOf(card);
  return !ctx.inf.unseen.some((c) => suitOf(c) === s && rankOf(c) > rankOf(card));
}

/** Unseen cards of `card`'s suit ranked above it. */
export function higherUnseen(ctx: PlayCtx, card: CardId): CardId[] {
  const s = suitOf(card);
  return ctx.inf.unseen.filter((c) => suitOf(c) === s && rankOf(c) > rankOf(card));
}

/** Playing `card` now would make me the current winner of the trick. */
export function winsNow(ctx: PlayCtx, card: CardId): boolean {
  if (card === 'EX') return false;
  return trickWinner([...ctx.trick, { seat: ctx.info.seat, card }]) === ctx.info.seat;
}

/** The current winner of the trick is an opponent (false on an empty or Excuse-only trick). */
export function opponentWinning(ctx: PlayCtx): boolean {
  if (!ctx.trick.some((p) => p.card !== 'EX')) return false;
  return isOpponent(ctx, trickWinner(ctx.trick));
}

export type WinRisk = { kind: 'sure' } | { kind: 'threat'; seat: number } | { kind: 'possible' };

/**
 * If `card` wins the trick now, can an opponent still to play take it?
 * 'sure': no opponent behind can beat it. 'threat': an opponent behind has shown a void in the led suit
 * and may still trump over it. 'possible': someone behind could beat it, nothing more is known.
 */
export function winRisk(ctx: PlayCtx, card: CardId): WinRisk {
  const after = [...ctx.trick, { seat: ctx.info.seat, card }];
  const led = ledSuit(after) as Suit | 'T';
  let possible = false;
  for (const s of behindSeats(ctx).filter((x) => isOpponent(ctx, x))) {
    if (isTrump(card)) {
      if (!mayHoldTrumpAbove(ctx, s, rankOf(card))) continue;
      if (led !== 'T' && ctx.inf.voids[s]?.has(led)) return { kind: 'threat', seat: s };
      possible = true;
    } else {
      const higher = ctx.inf.unseen.some((c) => suitOf(c) === led && rankOf(c) > rankOf(card) && couldHold(ctx, s, c));
      const ruff = mayHoldTrumpAbove(ctx, s, 0);
      if (ctx.inf.voids[s]?.has(led)) {
        if (ruff) return { kind: 'threat', seat: s };
        continue;
      }
      if (higher || ruff) possible = true;
    }
  }
  return possible ? { kind: 'possible' } : { kind: 'sure' };
}

/** Side (non-trump) cards in hand grouped by suit. */
export function sideSuits(ctx: PlayCtx): Map<Suit, CardId[]> {
  const m = new Map<Suit, CardId[]>();
  for (const c of ctx.info.hand) {
    if (c === 'EX' || isTrump(c)) continue;
    const s = suitOf(c) as Suit;
    m.set(s, [...(m.get(s) ?? []), c]);
  }
  return m;
}

/** Side cards that are not masters (sure losers or uncertain cards). */
export function sideLosers(ctx: PlayCtx): CardId[] {
  return [...sideSuits(ctx).values()].flat().filter((c) => !isMaster(ctx, c));
}

/** Suits I hold whose best card is not master. */
export function uncontrolledSuits(ctx: PlayCtx): Suit[] {
  return [...sideSuits(ctx).entries()].filter(([, cs]) => !cs.some((c) => isMaster(ctx, c))).map(([s]) => s);
}

/** Longest side suit with at least `min` cards (ties: the first in hand order), or null. */
export function longSuit(ctx: PlayCtx, min = 4): Suit | null {
  let best: Suit | null = null;
  let n = min - 1;
  for (const [s, cs] of sideSuits(ctx)) if (cs.length > n) [best, n] = [s, cs.length];
  return best;
}

/** My trumps that no unseen trump outranks, highest first. */
export function masterTrumps(ctx: PlayCtx): CardId[] {
  return myTrumps(ctx).filter((c) => isMaster(ctx, c)).sort((a, b) => rankOf(b) - rankOf(a));
}

export function plural(n: number, word: string): string {
  return `${n} ${word}${n > 1 ? 's' : ''}`;
}

/**
 * Prospective: the taker's chelem is still on — announced, or (unannounced) the taker has won every completed
 * trick from trick 14 on, so the Excuse played to the last trick would win it (FFT, engine Task 9 ruling).
 * Not inference.ts's `chelemInProgress`, which judges a finished last trick retrospectively.
 */
export function chelemStillPossible(ctx: PlayCtx): boolean {
  if (ctx.info.chelemAnnounced) return true;
  const done = ctx.info.tricks.filter((t) => t.winner !== null);
  return ctx.trickNo >= 14 && done.every((t) => t.winner === ctx.info.taker);
}

/** What I can say about the trumps my opponents still hold. */
export interface OppTrumps {
  /** Unseen trumps that some opponent may actually hold (voids, ceilings and known holders respected). */
  n: number;
  /** True when every one of those `n` trumps is certainly in an opponent's hand; otherwise `n` is a maximum. */
  exact: boolean;
  /**
   * Where else those trumps may be: 'partners' (defender view: the other two defenders' hands) and/or
   * 'chien' (Garde Sans / Garde Contre: the chien was never seen). On a Prise/Garde the chien was shown to
   * everyone and the écart can only hold shown trumps, so no trump is ever "maybe in the chien" then.
   */
  alsoIn: ('partners' | 'chien')[];
  /** Who the opponents are, for texts: "la défense" (taker view) or "le preneur" (defender view). */
  subject: string;
  /** Opponents who may still hold a trump. */
  holders: number[];
  /** Balanced estimate of one holder's trumps: ceil(n / holders). 0 when nobody can hold one. */
  perHolder: number;
}

export function oppTrumps(ctx: PlayCtx): OppTrumps {
  const opps = opponents(ctx);
  const trumps = ctx.inf.unseen.filter(isTrump);
  const held = trumps.filter((c) => opps.some((o) => mayHoldTrump(ctx, o, c)));
  const holders = opps.filter((o) => held.some((c) => mayHoldTrump(ctx, o, c)));
  const alsoIn: OppTrumps['alsoIn'] = [];
  if (ctx.role === 'defense') {
    // From a defender the only opponent is the taker; my partners may hold some of these trumps.
    const partners = [0, 1, 2, 3].filter((s) => s !== ctx.info.seat && s !== ctx.info.taker);
    if (held.some((c) => partners.some((p) => mayHoldTrump(ctx, p, c)))) alsoIn.push('partners');
  }
  if (ctx.info.contract === 'garde_sans' || ctx.info.contract === 'garde_contre') alsoIn.push('chien');
  return {
    n: held.length,
    exact: alsoIn.length === 0,
    alsoIn,
    subject: ctx.role === 'taker' ? 'la défense' : 'le preneur',
    holders,
    perHolder: holders.length === 0 ? 0 : Math.ceil(held.length / holders.length),
  };
}

function mayHoldTrump(ctx: PlayCtx, seat: number, c: CardId): boolean {
  if (ctx.inf.voids[seat]?.has('T')) return false;
  const ceiling = ctx.inf.trumpCeiling[seat];
  return (ceiling === null || rankOf(c) <= ceiling) && couldHold(ctx, seat, c);
}

/**
 * "la défense a encore 5 atouts" / "la défense a au plus 5 atouts (d'autres sont peut-être au chien)" (taker view);
 * "le preneur a au plus 5 atouts (certains sont peut-être chez vos partenaires)" (defender view).
 */
export function oppTrumpsText(t: OppTrumps, who = t.subject): string {
  if (t.n === 0) return `${who} n'a plus d'atout`;
  if (t.exact) return `${who} a encore ${plural(t.n, 'atout')}`;
  const where = t.alsoIn.includes('partners')
    ? `certains sont peut-être chez vos partenaires${t.alsoIn.includes('chien') ? ' ou au chien' : ''}`
    : "d'autres sont peut-être au chien";
  return `${who} a au plus ${plural(t.n, 'atout')} (${where})`;
}

/**
 * How to name the trump `card` I would play to the current trick, truthfully: "votre plus petit atout" only when it
 * is the lowest trump I hold (the Petit aside), else "le plus petit atout qui monte / qui passe"; the verb follows the
 * trick (a trump lead: monter; a side lead nobody trumped yet: couper; already trumped: surcouper).
 */
export function trumpPlayWords(ctx: PlayCtx, card: CardId): { name: string; verb: 'montez' | 'coupez' | 'surcoupez'; over: string } {
  const lowestHeld = myTrumps(ctx).filter((c) => c !== 'T01').sort((a, b) => rankOf(a) - rankOf(b))[0];
  const led = ledSuit(ctx.trick);
  const verb = led === 'T' ? 'montez' : ctx.trick.some((p) => isTrump(p.card)) ? 'surcoupez' : 'coupez';
  const name = card === lowestHeld
    ? lowestTrumpName(ctx, card)
    : `${withArticle(card)}, le plus petit atout qui ${verb === 'montez' ? 'monte' : 'passe'}`;
  // What an opponent behind would do to beat it.
  const over = led === 'T' ? 'monte au-dessus' : 'surcoupe';
  return { name, verb, over };
}

/**
 * "votre plus petit atout, le 2 d'atout" for the lowest trump I hold; "votre plus petit atout après le Petit, le 2
 * d'atout (gardez le Petit)" when I also hold the Petit, which the advice keeps on purpose.
 */
export function lowestTrumpName(ctx: PlayCtx, card: CardId): string {
  return ctx.info.hand.includes('T01') && card !== 'T01'
    ? `votre plus petit atout après le Petit, ${withArticle(card)} (gardez le Petit)`
    : `votre plus petit atout, ${withArticle(card)}`;
}
