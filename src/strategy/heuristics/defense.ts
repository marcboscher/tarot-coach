import { type CardId, type Suit, isTrump, points, rankOf, suitOf } from '../../engine/cards';
import { ledSuit } from '../../engine/legality';
import { currentWinner } from '../../engine/trick';
import { capitalize, cardList, deCard, withArticle } from '../fr';
import { GENERAL_HEURISTICS } from './general';
import type { Heuristic, PlayCtx } from './index';
import {
  SUIT_NAMES, behindSeats, couldHold, fmtPts, isMaster, mayHoldTrumpAbove, myTrumps, plural, reason,
  lowestTrumpName, seatLabel, sideSuits, trumpPlayWords, winRisk, winsNow,
} from './util';

// Defence card-play heuristics (KB §4 DEF-xx, §5 GEN-06, §7 MIS-07…MIS-17).
//
// Weight scale (shared with taker.ts and general.ts):
//   strong recommendation ±30..50 · normal ±10..25 · nudge ±3..8.
// A heuristic returns null for cards it has no opinion about.
//
// Seat vocabulary (KB §0, FFT definitions; play passes to the right, (s + 1) % 4 plays after s):
//   devant = the taker's left neighbour, plays just BEFORE the taker: (taker + 3) % 4;
//   milieu = opposite the taker: (taker + 2) % 4;
//   fond   = the taker's right neighbour, plays just AFTER the taker: (taker + 1) % 4.
//
// Signals follow the FFT system (KB §4.4). Where KB §4.8 records a disagreement, only the FFT-school
// option is encoded: no trump lead without Petit protection (D-1), honour-showing low leads from fond and
// milieu only (D-2), no Petit signal by a big trump (D-3), no low-card positive appel (D-4/DEF-49),
// Excuse on the first defence trump lead = "stop" (D-5).
//
// Signals the computer defenders read back: DEF-34 "stop" (no more trump leads, via the trump verdict) and DEF-33
// high-low (return the suit for the partner's ruff). DEF-30/31 and DEF-34's "je tiens la couleur" are taught as
// conventions only: their texts state the FFT meaning without promising a partner's reaction.
//
// DEF-10 vs DEF-13 (no §4.8 ruling): DEF-10 names the Dame-Cavalier and Cavalier-Valet doubletons as a weak hand's
// lead, so that specific case wins over DEF-13's "Dame seconde" / "suit headed by a Dame or Cavalier"; the top
// honour is led.
//
// Lead rules never argue on the same card: the positive lead rules (DEF-05/11/18/23/30) only fire on a
// card no negative lead rule discourages (`discouraged`), and the trump-lead rules share one verdict.
//
// Not encoded (pure plans or no single-card signal): DEF-01/02/03/06 (roles; main forte is a helper),
// DEF-04/38 (a partner's King lead is used by DEF-05), DEF-10 strong-hand branch (covered by DEF-11), DEF-12 suit leads,
// DEF-14/15 (only the 21 lead, via DEF-59), the taker's bid (no KB lead rule depends on it; the contract
// only matters through the chien being seen or not), DEF-17 void part (contradicts DEF-23), DEF-21, DEF-24
// (2 pour 1: mentioned by DEF-23), DEF-27 (master trumps get no lead bonus), DEF-29 (= GEN-05 economy),
// DEF-32/35/36/37 (multi-trick signals), DEF-40, DEF-44/49 (positive appel), DEF-46, DEF-50, DEF-56/MIS-18,
// DEF-58, DEF-62, DEF-63, DEF-64, DEF-65 (= MIS-13), GEN-04, GEN-12 (= MIS-15), MIS-16.

const BIG = 16; // "gros atout": 16 and above
const EARLY = 6; // "early" in the deal, in tricks

type DefSeat = 'devant' | 'milieu' | 'fond';

function takerOf(ctx: PlayCtx): number {
  return ctx.info.taker!;
}

/** A defender's seat relative to the taker (null for the taker himself). */
function seatOf(ctx: PlayCtx, seat: number): DefSeat | null {
  const rel = (seat - takerOf(ctx) + 4) % 4;
  return rel === 3 ? 'devant' : rel === 2 ? 'milieu' : rel === 1 ? 'fond' : null;
}

/** My own seat (I am a defender). */
function defSeat(ctx: PlayCtx): DefSeat {
  return seatOf(ctx, ctx.info.seat)!;
}

const SEAT_TEXT: Record<DefSeat, string> = {
  devant: 'devant le preneur (vous jouez juste avant lui)',
  milieu: 'au milieu (en face du preneur)',
  fond: 'au fond (vous jouez juste après le preneur)',
};

/** "le preneur (votre voisin de gauche)". */
function takerName(ctx: PlayCtx): string {
  return `le preneur (${seatLabel(ctx, takerOf(ctx))})`;
}

/** "votre partenaire (votre vis-à-vis)". */
function partnerName(ctx: PlayCtx, seat: number): string {
  return `votre partenaire (${seatLabel(ctx, seat)})`;
}

function takerPlayed(ctx: PlayCtx): boolean {
  return ctx.trick.some((p) => p.seat === takerOf(ctx));
}

function takerCanTrump(ctx: PlayCtx): boolean {
  return mayHoldTrumpAbove(ctx, takerOf(ctx), 0);
}

function takerVoidIn(ctx: PlayCtx, s: Suit): boolean {
  return ctx.inf.voids[takerOf(ctx)]?.has(s) ?? false;
}

function isPartner(ctx: PlayCtx, seat: number): boolean {
  return seat !== ctx.info.seat && seat !== takerOf(ctx);
}

function suitCards(ctx: PlayCtx, s: Suit): CardId[] {
  return sideSuits(ctx).get(s) ?? [];
}

function holds(cards: CardId[], rank: number): boolean {
  return cards.some((c) => rankOf(c) === rank);
}

/** No card of the suit has been played in the deal yet. */
function unopened(ctx: PlayCtx, s: Suit): boolean {
  return ![...ctx.inf.played].some((c) => suitOf(c) === s);
}

function lowest(cards: CardId[]): CardId {
  return [...cards].sort((a, b) => rankOf(a) - rankOf(b))[0];
}

function sideCard(card: CardId): boolean {
  return card !== 'EX' && !isTrump(card);
}

/** KB DEF-06 main forte: ≥ 5 trumps and a held suit (a Roi with ≥ 3 more cards, or Roi-Dame). */
function mainForte(ctx: PlayCtx): boolean {
  if (myTrumps(ctx).length < 5) return false;
  return [...sideSuits(ctx).values()].some((cs) => holds(cs, 14) && (cs.length >= 4 || holds(cs, 13)));
}

/** The Petit is neither in my hand nor played. */
function petitOut(ctx: PlayCtx): boolean {
  return ctx.inf.unseen.includes('T01');
}

function chienShown(ctx: PlayCtx): boolean {
  return ctx.info.chienSeen.length > 0;
}

function completed(ctx: PlayCtx) {
  return ctx.info.tricks.filter((t) => t.winner !== null);
}

/** Side suits the taker led in a completed trick. */
function takerLedSuits(ctx: PlayCtx): Set<Suit> {
  const out = new Set<Suit>();
  for (const t of completed(ctx)) {
    const first = t.cards.find((p) => p.card !== 'EX');
    if (first && first.seat === takerOf(ctx) && sideCard(first.card)) out.add(suitOf(first.card) as Suit);
  }
  return out;
}

/** Suits a partner has discarded (played a side card of another suit than the one led). */
function partnerDiscards(ctx: PlayCtx): Set<Suit> {
  const out = new Set<Suit>();
  for (const t of ctx.info.tricks) {
    t.cards.forEach((p, i) => {
      if (!isPartner(ctx, p.seat) || !sideCard(p.card)) return;
      const led = ledSuit(t.cards.slice(0, i));
      if (led !== null && suitOf(p.card) !== led) out.add(suitOf(p.card) as Suit);
    });
  }
  return out;
}

/** The winning card of the current trick, or null. */
function winningCard(ctx: PlayCtx): { seat: number; card: CardId } | null {
  const w = currentWinner(ctx.trick);
  return w === null ? null : ctx.trick.find((p) => p.seat === w && p.card !== 'EX') ?? null;
}

/**
 * KB DEF-47 "safe to charge" `[OWN]`: a partner wins now and either the taker has already played (only
 * defenders remain), or the taker cannot beat the winning card by count (no higher trump he may hold; for a
 * side card, no higher card of the suit he may hold and no trump, or a card of the suit he must play).
 */
function defenceSure(ctx: PlayCtx): boolean {
  if (!ctx.partnerWinning) return false;
  if (takerPlayed(ctx)) return true;
  const w = winningCard(ctx);
  if (!w) return false;
  const t = takerOf(ctx);
  if (isTrump(w.card)) return !mayHoldTrumpAbove(ctx, t, rankOf(w.card));
  const s = suitOf(w.card);
  if (ctx.inf.unseen.some((c) => suitOf(c) === s && rankOf(c) > rankOf(w.card) && couldHold(ctx, t, c))) return false;
  if (!takerCanTrump(ctx)) return true;
  return Object.entries(ctx.inf.knownHolders).some(([c, h]) => h === t && suitOf(c) === s);
}

/** "le preneur a déjà joué" / "le preneur, qui joue après vous, ne peut plus battre le 20 d'atout". */
function sureWhy(ctx: PlayCtx): string {
  if (takerPlayed(ctx)) return 'le preneur a déjà joué';
  return `le preneur, qui joue après vous, ne peut plus battre ${withArticle(winningCard(ctx)!.card)}`;
}

/** I play a side card of another suit than the one led (no card of the led suit, no trump to play). */
function isDiscard(ctx: PlayCtx, card: CardId): boolean {
  const led = ledSuit(ctx.trick);
  return led !== null && sideCard(card) && suitOf(card) !== led;
}

function takerPoignee(ctx: PlayCtx) {
  return ctx.info.poignees.find((p) => p.seat === takerOf(ctx));
}

// ---------------------------------------------------------------------------------------------------------
// Following: charging, Petit, discards

/** MIS-11: an honour (Cavalier and above) in a suit nobody has played, held 3rd or longer, may still make a trick. */
function mis11(ctx: PlayCtx, card: CardId): boolean {
  if (!isDiscard(ctx, card) || rankOf(card) < 12) return false;
  const s = suitOf(card) as Suit;
  if (!unopened(ctx, s) || suitCards(ctx, s).length < 3) return false;
  // Exception: the taker has followed in the three other side suits, so this one is probably his void.
  const t = takerOf(ctx);
  const followed = (x: Suit) => ctx.info.tricks.some((tr) => {
    const led = ledSuit(tr.cards);
    return led === x && tr.cards.some((p) => p.seat === t && suitOf(p.card) === x);
  });
  return !(['S', 'H', 'D', 'C'] as Suit[]).filter((x) => x !== s).every(followed);
}

/** DEF-41/42 endangered points: a lone Dame/Cavalier, a Cavalier second, a Roi second (or sec). */
function endangered(ctx: PlayCtx, card: CardId): boolean {
  const len = suitCards(ctx, suitOf(card) as Suit).length;
  const r = rankOf(card);
  return (r === 14 && len <= 2) || (r === 13 && len === 1) || (r === 12 && len <= 2);
}

function chargeCandidates(ctx: PlayCtx): CardId[] {
  return ctx.legal.filter((c) => sideCard(c) && points(c) >= 1.5 && !mis11(ctx, c));
}

/** DEF-47 branch weights: the card to charge first (alone / against a poignée), or another that may follow it. */
export const DEF47_CHARGE = 30;
export const DEF47_CHARGE_POIGNEE = 35;
export const DEF47_ALSO = 10;

/** DEF-47 (+ DEF-41/42/48): when the defence surely wins the trick, load it with points. */
const DEF_47: Heuristic = {
  id: 'DEF-47', role: 'defense', phase: 'follow', confidence: 'sourced',
  score(ctx, card) {
    if (!defenceSure(ctx)) return null;
    const cands = chargeCandidates(ctx);
    if (!cands.includes(card)) return null;
    const key = (c: CardId) => points(c) + (takerVoidIn(ctx, suitOf(c) as Suit) ? 1.5 : 0) + (endangered(ctx, c) ? 0.5 : 0);
    const top = [...cands].sort((a, b) => key(b) - key(a) || points(b) - points(a))[0];
    const w = winningCard(ctx)!;
    // With another defender still to play, only the defence's win is certain (he may overtake the partner).
    const winner = behindSeats(ctx).some((x) => isPartner(ctx, x)) ? 'Votre camp' : capitalize(partnerName(ctx, w.seat));
    const head = `${winner} remporte ce pli à coup sûr, car ${sureWhy(ctx)}`;
    const poignee = takerPoignee(ctx) ? ' Contre une poignée, déchargez vos points le plus tôt possible.' : '';
    if (card !== top) {
      return reason(this, `${head} : ${withArticle(card)} (${fmtPts(points(card))}) peut aussi y aller, mais chargez d'abord ${withArticle(top)}.${poignee}`, DEF47_ALSO);
    }
    let why = '';
    if (isDiscard(ctx, card)) {
      const s = suitOf(card) as Suit;
      if (takerVoidIn(ctx, s)) why = ` Le preneur coupe ${SUIT_NAMES[s]} : ces points ne feraient jamais de pli autrement.`;
      else if (endangered(ctx, card)) why = ` C'est votre honneur le plus exposé (${plural(suitCards(ctx, s).length, 'carte')} à ${SUIT_NAMES[s]}).`;
    }
    return reason(this, `${head} : chargez ${withArticle(card)} (${fmtPts(points(card))}).${why}${poignee}`, poignee ? DEF47_CHARGE_POIGNEE : DEF47_CHARGE);
  },
};

/** MIS-11 (DEF-43): don't discard an honour in a suit nobody has played yet. */
const MIS_11: Heuristic = {
  id: 'MIS-11', role: 'defense', phase: 'follow', confidence: 'sourced',
  score(ctx, card) {
    if (!mis11(ctx, card)) return null;
    const s = suitOf(card) as Suit;
    return reason(this, `Ne vous défaussez pas ${deCard(card)} : personne n'a encore joué ${SUIT_NAMES[s]}, le preneur en a peut-être, et avec ${suitCards(ctx, s).length} cartes cet honneur peut encore faire un pli.`, -8);
  },
};

/** MIS-10 / GEN-06: no points in a partner's trick while the taker, still to play, may take it. */
const MIS_10: Heuristic = {
  id: 'MIS-10', role: 'defense', phase: 'follow', confidence: 'sourced',
  score(ctx, card) {
    if (!ctx.partnerWinning || takerPlayed(ctx) || defenceSure(ctx)) return null;
    if (!sideCard(card) || points(card) < 1.5) return null;
    if (winsNow(ctx, card) && winRisk(ctx, card).kind === 'sure') return null;
    const others = ctx.legal.filter((c) => c !== card && c !== 'EX');
    if (others.length === 0) return null;
    return reason(this, `Ne chargez pas encore : ${takerName(ctx)} joue après vous et pourrait prendre ce pli (en coupant ou avec une carte plus forte). Vous y perdriez ${withArticle(card)} (${fmtPts(points(card))}) ; gardez vos points pour un pli sûr.`, -Math.round(points(card) * 3));
  },
};

/**
 * GEN-06 (+ GEN-05): a partner wins the trick and there is nothing to charge — stay under him with the least
 * valuable card (following suit, or the smallest trump on a trump lead). Discards are DEF-45's.
 */
const GEN_06: Heuristic = {
  id: 'GEN-06', role: 'defense', phase: 'follow', confidence: 'sourced',
  score(ctx, card) {
    if (!ctx.partnerWinning || card === 'EX' || card === 'T01' || isDiscard(ctx, card)) return null;
    if (isTrump(card) && ledSuit(ctx.trick) !== 'T') return null; // a forced ruff of the partner's card: DEF-28, MIS-13
    if (defenceSure(ctx) && chargeCandidates(ctx).length > 0) return null; // DEF-47 charges
    const cards = ctx.legal.filter((c) => c !== 'EX' && c !== 'T01' && !isDiscard(ctx, c));
    if (cards.length < 2) return null;
    const under = cards.filter((c) => !winsNow(ctx, c));
    // All of them go over the partner: with trumps after the taker has played, MIS-13 decides.
    if (under.length === 0 && isTrump(cards[0]) && takerPlayed(ctx)) return null;
    const low = [...(under.length > 0 ? under : cards)].sort((a, b) => points(a) - points(b) || rankOf(a) - rankOf(b))[0];
    if (card !== low || points(card) >= 1.5) return null;
    const w = winningCard(ctx)!;
    const what = isTrump(card) ? lowestTrumpName(ctx, card) : `votre plus petite carte, ${withArticle(card)}`;
    if (under.length === 0) {
      // Forced over the partner, not trying to win: spend the least.
      const play = isTrump(card) ? `. Vous devez monter : jouez ${trumpPlayWords(ctx, card).name}` : ` : jouez la plus petite, ${withArticle(card)}`;
      return reason(this, `Toutes vos cartes passent au-dessus ${deCard(w.card)} de ${partnerName(ctx, w.seat)}${takerPlayed(ctx) ? '' : ` et ${takerName(ctx)} joue après vous`}${play}.`, 3);
    }
    if (defenceSure(ctx)) {
      return reason(this, `${capitalize(partnerName(ctx, w.seat))} gagne ce pli avec ${withArticle(w.card)} et vous n'avez aucun honneur à y charger : jouez ${what}, et gardez les autres pour la suite.`, 3);
    }
    return reason(this, `${capitalize(partnerName(ctx, w.seat))} mène avec ${withArticle(w.card)} et ${takerName(ctx)} joue après vous : ne mettez rien de valeur dans ce pli, jouez ${what}.`, 3);
  },
};

/** DEF-20 / MIS-17: don't play your Roi on the taker's lead in his suit unless you hold Roi-Dame. */
const DEF_20: Heuristic = {
  id: 'DEF-20', role: 'defense', phase: 'follow', confidence: 'sourced',
  score(ctx, card) {
    const lead = ctx.trick.find((p) => p.card !== 'EX');
    if (!lead || lead.seat !== takerOf(ctx) || !sideCard(lead.card) || rankOf(card) !== 14 || suitOf(card) !== suitOf(lead.card)) return null;
    const s = suitOf(card) as Suit;
    if (holds(suitCards(ctx, s), 13) || defenceSure(ctx)) return null; // Roi-Dame, or charging (DEF-47)
    // Last to play, the Roi simply wins the trick: GEN-05 decides there.
    if (ctx.seatPosition === 3 || !ctx.legal.some((c) => c !== card && c !== 'EX')) return null;
    return reason(this, `Ne mettez pas votre Roi de ${SUIT_NAMES[s]} sur l'entame du preneur : il joue probablement sa longue pour faire tomber votre Roi et affranchir ses honneurs. Gardez-le : le preneur ne coupe pas sa propre longue, votre Roi fera probablement son pli plus tard, sauf si vous avez aussi la Dame.`, -15);
  },
};

/** DEF-55 positive branch weights: the Petit wins a trick the taker can no longer take / slips under a partner's sure trump. */
export const DEF55_WINS = 35;
export const DEF55_SLIPS = 40;

/** DEF-55 / DEF-57: save the Petit under a partner's sure trump; never expose it. */
const DEF_55: Heuristic = {
  id: 'DEF-55', role: 'defense', phase: 'endgame', confidence: 'sourced',
  score(ctx, card) {
    if (card !== 'T01' || (ctx.trick.length === 0 && !takerCanTrump(ctx))) return null;
    if (ctx.trick.length === 0) {
      return reason(this, `N'entamez pas le Petit : ${takerName(ctx)} a peut-être encore de l'atout et le prendrait avec n'importe lequel.`, -40);
    }
    if (winsNow(ctx, card)) {
      const risk = winRisk(ctx, card);
      if (risk.kind === 'sure') {
        return reason(this, `Le Petit gagne ce pli et le preneur ne peut plus le surcouper : sauvez-le maintenant (${fmtPts(4.5)} et un oudler pour la défense).`, DEF55_WINS);
      }
      return reason(this, `Ne risquez pas le Petit : ${takerName(ctx)} joue après vous et peut encore surcouper.`, -15);
    }
    if (!ctx.partnerWinning) return null; // lost under the taker: GEN-05
    const w = winningCard(ctx)!;
    if (defenceSure(ctx)) {
      return reason(this, `${capitalize(partnerName(ctx, w.seat))} gagne ce pli à coup sûr avec ${withArticle(w.card)}, car ${sureWhy(ctx)} : glissez le Petit dessous, il est sauvé pour la défense.`, DEF55_SLIPS);
    }
    return reason(this, `Ne glissez pas le Petit sous ${withArticle(w.card)} : ${takerName(ctx)} joue après vous et pourrait surcouper, le Petit serait alors perdu.`, -20);
  },
};

/**
 * MIS-13 (DEF-65): when the rules force me over a partner's winning ruff, spend as little as possible.
 * Also when the taker has played and I must ruff a partner's winning side card (the trick stays ours).
 */
const MIS_13: Heuristic = {
  id: 'MIS-13', role: 'defense', phase: 'follow', confidence: 'sourced',
  score(ctx, card) {
    const w = winningCard(ctx);
    const led = ledSuit(ctx.trick);
    // A partner winning a side-suit trick (on a defence trump lead, DEF-25/26 decide). With the taker still to
    // play after a partner's side card, DEF-28 decides.
    if (!ctx.partnerWinning || !w || !isTrump(card) || led === null) return null;
    const trumps = ctx.legal.filter((c) => c !== 'EX');
    if (trumps.length < 2 || !trumps.every((c) => isTrump(c) && winsNow(ctx, c))) return null;
    const asc = [...trumps].sort((a, b) => rankOf(a) - rankOf(b));
    if (led === 'T') {
      // A trump lead: the taker has played and a partner wins; I must still go over him (DEF-25/26 rule the
      // tricks the taker has not played to yet).
      if (!takerPlayed(ctx) || card !== asc.find((c) => c !== 'T01')) return null;
      return reason(this, `Vous devez monter sur ${withArticle(w.card)} de ${partnerName(ctx, w.seat)}, alors que le preneur a déjà joué et que le pli reste à la défense : montez au plus juste avec ${withArticle(card)}.`, 5);
    }
    if (!isTrump(w.card) && !takerPlayed(ctx)) {
      // Forced to ruff a partner's winning side card in front of the taker. Early in the deal DEF-28 decides.
      if (ctx.trickNo <= EARLY || card === 'T01') return null;
      const safe = asc.find((c) => c !== 'T01' && winRisk(ctx, c).kind === 'sure');
      const pick = safe ?? asc.find((c) => c !== 'T01');
      if (card !== pick) return null;
      return safe
        ? reason(this, `Vous n'avez plus de cette couleur : vous devez couper ${withArticle(w.card)} de votre partenaire. ${capitalize(withArticle(card))} est le plus petit atout que ${takerName(ctx)} ne pourra pas surcouper.`, 6)
        : reason(this, `Vous n'avez plus de cette couleur : vous devez couper ${withArticle(w.card)} de votre partenaire. Coupez avec ${lowestTrumpName(ctx, card)} : si ${takerName(ctx)} surcoupe, vous perdez le moins possible.`, 4);
    }
    if (takerPlayed(ctx)) {
      if (card !== asc[0]) return null;
      if (!isTrump(w.card)) {
        return reason(this, `Vous devez couper, alors que ${partnerName(ctx, w.seat)} gagne déjà ce pli avec ${withArticle(w.card)} et que le preneur a joué : coupez avec ${withArticle(card)}, le plus petit atout, et gardez les autres.`, 5);
      }
      return reason(this, `Vous êtes obligé de surcouper ${withArticle(w.card)} de ${partnerName(ctx, w.seat)} : faites-le avec ${withArticle(card)}, le plus petit possible ; le pli reste à la défense.`, 8);
    }
    const sure = asc.find((c) => winRisk(ctx, c).kind === 'sure');
    if (card !== (sure ?? asc[0])) return null;
    return sure
      ? reason(this, `Vous devez surcouper ${withArticle(w.card)} de votre partenaire : ${withArticle(card)} est le plus petit atout que ${takerName(ctx)} ne pourra pas surcouper.`, 8)
      : reason(this, `Vous devez surcouper ${withArticle(w.card)} de votre partenaire : faites-le au plus juste avec ${withArticle(card)}.`, 5);
  },
};

/** DEF-28: an early ruff in front of the taker is made with an intermediate trump (12–17). */
const DEF_28: Heuristic = {
  id: 'DEF-28', role: 'defense', phase: 'follow', confidence: 'sourced',
  score(ctx, card) {
    const led = ledSuit(ctx.trick);
    if (led === null || led === 'T' || !isTrump(card) || takerPlayed(ctx) || ctx.trickNo > EARLY) return null;
    const w = winningCard(ctx);
    if (!w || isTrump(w.card)) return null; // over-ruffing a partner: MIS-13
    const trumps = ctx.legal.filter((c) => c !== 'EX');
    if (!trumps.every(isTrump) || trumps.length < 2) return null;
    const asc = [...trumps].sort((a, b) => rankOf(a) - rankOf(b));
    if (winRisk(ctx, asc[0]).kind === 'sure') return null; // the smallest is already safe
    const r = rankOf(card);
    if (r < 12 || r > 17 || trumps.every((c) => rankOf(c) >= 12 && rankOf(c) <= 17)) return null;
    return reason(this, `Coupe en début de donne devant le preneur : prenez un atout moyen comme ${withArticle(card)}. Il résiste mieux à la surcoupe qu'un petit, et vous gardez vos gros atouts pour plus tard.`, 5);
  },
};

/** DEF-25 / DEF-26: devant's trump on a defence trump lead (fond's lead: biggest; milieu's lead: no big trump). */
const DEF_25: Heuristic = {
  id: 'DEF-25', role: 'defense', phase: 'follow', confidence: 'sourced',
  score(ctx, card) {
    const lead = ctx.trick[0];
    if (!lead || !isTrump(lead.card) || defSeat(ctx) !== 'devant' || seatOf(ctx, lead.seat) !== 'fond' || mainForte(ctx)) return null;
    const trumps = ctx.legal.filter((c) => c !== 'EX' && c !== 'T01');
    if (trumps.length < 2 || !isTrump(card)) return null;
    const top = [...trumps].sort((a, b) => rankOf(b) - rankOf(a))[0];
    if (card !== top) return null;
    return reason(this, `Votre partenaire au fond a entamé atout : vous jouez juste avant le preneur, mettez votre plus gros atout (${withArticle(card)}) pour l'obliger à sortir ses gros atouts.`, 8);
  },
};

const DEF_26: Heuristic = {
  id: 'DEF-26', role: 'defense', phase: 'follow', confidence: 'sourced',
  score(ctx, card) {
    const lead = ctx.trick[0];
    if (!lead || !isTrump(lead.card) || defSeat(ctx) !== 'devant' || seatOf(ctx, lead.seat) !== 'milieu') return null;
    if (!isTrump(card) || rankOf(card) < BIG || rankOf(card) > 20 || ctx.info.hand.includes('EX')) return null;
    if (!ctx.legal.some((c) => isTrump(c) && rankOf(c) < BIG)) return null;
    return reason(this, `Sur l'entame atout de votre partenaire en face du preneur, ne mettez pas ${withArticle(card)} : ce gros atout vaudra plus tard, joué derrière le preneur. Montez au plus juste.`, -8);
  },
};

/**
 * DEF-33: FFT signal — in a defence suit, high-then-low shows a doubleton (you will ruff the third round).
 * Both sides: following, play the high card of a small doubleton first; leading, read a partner's high-low and
 * return the suit for his ruff.
 */
const DEF_33: Heuristic = {
  id: 'DEF-33', role: 'defense', phase: 'endgame', confidence: 'sourced',
  score(ctx, card) {
    if (ctx.trick.length === 0) return ruffReturn(this, ctx, card);
    const lead = ctx.trick.find((p) => p.card !== 'EX');
    if (!lead || !isPartner(ctx, lead.seat) || !sideCard(lead.card) || !sideCard(card)) return null;
    const s = suitOf(lead.card) as Suit;
    if (suitOf(card) !== s) return null;
    const mine = suitCards(ctx, s);
    if (mine.length !== 2 || mine.some((c) => rankOf(c) > 10)) return null;
    if (completed(ctx).some((t) => ledSuit(t.cards) === s)) return null; // first round only
    if (ctx.trick.some((p) => p.seat === takerOf(ctx)) && !ctx.partnerWinning) return null;
    if (card !== mine.find((c) => c !== lowest(mine))) return null;
    return reason(this, `Signal FFT : avec deux cartes à ${SUIT_NAMES[s]}, jouez d'abord la plus haute (${withArticle(card)}) puis la petite. Vos partenaires sauront que vous pourrez couper au troisième tour et pourront rejouer la couleur.`, 4);
  },
};

/** A partner's DEF-33 high-low in suit `s`: his two small cards, high first, on the first two rounds (led by a defender). */
function highLowSignal(ctx: PlayCtx, s: Suit): { seat: number; cards: [CardId, CardId] } | null {
  const rounds = completed(ctx).filter((t) => ledSuit(t.cards) === s);
  if (rounds.length !== 2) return null;
  const leader = rounds[0].cards.find((p) => p.card !== 'EX');
  if (!leader || leader.seat === takerOf(ctx)) return null;
  for (let seat = 0; seat < 4; seat++) {
    if (!isPartner(ctx, seat) || seat === leader.seat) continue;
    const [a, b] = rounds.map((t) => t.cards.find((p) => p.seat === seat)?.card);
    if (!a || !b || suitOf(a) !== s || suitOf(b) !== s || rankOf(a) > 10 || rankOf(a) <= rankOf(b)) continue;
    return { seat, cards: [a, b] };
  }
  return null;
}

/** DEF-33 read: after a partner's high-low, lead the suit a third time for his ruff (unless the taker is void too). */
function ruffReturn(h: Heuristic, ctx: PlayCtx, card: CardId) {
  if (!sideCard(card) || !takerCanTrump(ctx)) return null;
  const s = suitOf(card) as Suit;
  const sig = highLowSignal(ctx, s);
  if (!sig || takerVoidIn(ctx, s) || !mayHoldTrumpAbove(ctx, sig.seat, 0)) return null;
  if (card !== lowest(suitCards(ctx, s)) || points(card) >= 1.5 || discouraged(ctx, card)) return null;
  return reason(h, `${capitalize(partnerName(ctx, sig.seat))} a joué ${withArticle(sig.cards[0])} puis ${withArticle(sig.cards[1])} : dans le système FFT, la plus haute d'abord montre un doubleton. Rejouez ${SUIT_NAMES[s]} avec ${withArticle(card)} : il n'en a probablement plus et pourra couper.`, 12);
}

/** DEF-45 (+ DEF-42, MIS-12): with nothing to charge, discard low from your shortest unguarded suit. */
const DEF_45: Heuristic = {
  id: 'DEF-45', role: 'defense', phase: 'follow', confidence: 'sourced',
  score(ctx, card) {
    if (!isDiscard(ctx, card) || points(card) !== 0.5) return null;
    if (defenceSure(ctx) && chargeCandidates(ctx).length > 0) return null; // DEF-47 charges instead
    const led = ledSuit(ctx.trick);
    const discarded = partnerDiscards(ctx);
    const suits = [...sideSuits(ctx).entries()]
      .filter(([s, cs]) => s !== led && !discarded.has(s) && !cs.some((c) => rankOf(c) >= 12) && cs.some((c) => points(c) === 0.5));
    if (suits.length === 0) return guardDiscard(this, ctx, card, discarded);
    suits.sort(([a, ca], [b, cb]) => Number(takerVoidIn(ctx, b)) - Number(takerVoidIn(ctx, a)) || ca.length - cb.length);
    const [s, cs] = suits[0];
    if (card !== lowest(cs.filter((c) => points(c) === 0.5))) return null;
    const why = takerVoidIn(ctx, s)
      ? `le preneur coupe ${SUIT_NAMES[s]}, ces cartes ne feront jamais de pli`
      : `${SUIT_NAMES[s]} est votre couleur la plus courte, vos partenaires comprendront que vous ne la tenez pas et garderont leurs gardes`;
    const keep = [...discarded].filter((x) => x !== led && suitCards(ctx, x).length > 0);
    const keepText = keep.length > 0 ? ` Gardez vos cartes à ${keep.map((x) => SUIT_NAMES[x]).join(' et ')} : un partenaire s'en est déjà défaussé, quelqu'un doit garder la couleur.` : '';
    return reason(this, `Défaussez-vous ${deCard(card)} : ${why}.${keepText}`, 5);
  },
};

/**
 * DEF-45 when every suit holds an honour to guard: discard a small card from the longest suit, which keeps its
 * honour guarded longest (not a suit a partner discarded: MIS-12).
 */
function guardDiscard(h: Heuristic, ctx: PlayCtx, card: CardId, discarded: Set<Suit>) {
  const led = ledSuit(ctx.trick);
  const suits = [...sideSuits(ctx).entries()]
    // Keep at least one small card next to the honours after the discard.
    .filter(([s, cs]) => s !== led && !discarded.has(s) && cs.filter((c) => rankOf(c) < 11).length >= 2)
    .sort(([, a], [, b]) => b.length - a.length);
  if (suits.length === 0) return null;
  const [s, cs] = suits[0];
  if (card !== lowest(cs.filter((c) => points(c) === 0.5))) return null;
  const honours = cs.filter((c) => rankOf(c) >= 11);
  const left = cs.length - 1 - honours.length;
  const keep = honours.length > 0 ? ` ; ${cardList(honours)} ${honours.length > 1 ? 'y gardent' : 'y garde'} encore ${left > 1 ? `${left} petites cartes` : 'une petite carte'}` : '';
  return reason(h, `Défaussez-vous ${deCard(card)} : avec ${plural(cs.length, 'carte')} à ${SUIT_NAMES[s]}, c'est la couleur où une petite carte manque le moins${keep}.`, 3);
}

// ---------------------------------------------------------------------------------------------------------
// Excuse

/** DEF-72 / DEF-50: against a poignée or an announced chelem, keep the Excuse. */
function keepExcuse(ctx: PlayCtx): boolean {
  return (takerPoignee(ctx) !== undefined || ctx.info.chelemAnnounced) && ctx.info.hand.length > 4;
}

const DEF_72: Heuristic = {
  id: 'DEF-72', role: 'defense', phase: 'endgame', confidence: 'sourced',
  score(ctx, card) {
    if (card !== 'EX' || !keepExcuse(ctx)) return null;
    const what = ctx.info.chelemAnnounced ? 'un chelem annoncé' : 'une poignée';
    return reason(this, `Contre ${what}, gardez l'Excuse : elle vous rallonge dans une couleur et vous évite de lâcher une garde. Placez-la seulement avant le dernier pli.`, -8);
  },
};

/** DEF-71: the Excuse is wasted on a trick the defence surely wins. */
const DEF_71: Heuristic = {
  id: 'DEF-71', role: 'defense', phase: 'follow', confidence: 'sourced',
  score(ctx, card) {
    // With 4 cards or fewer the Excuse must go before the last trick (MIS-05): a sure trick is then a fine place.
    if (card !== 'EX' || !defenceSure(ctx) || ctx.legal.length < 2 || ctx.info.hand.length <= 4) return null;
    return reason(this, "Ce pli est déjà gagné par la défense : l'Excuse n'y rapporte rien. Gardez-la pour un pli perdu, où elle vous évitera de donner une carte.", -10);
  },
};

/**
 * DEF-34: FFT Excuse signals — "stop trumps" on the defence's first trump lead; "I hold the suit" on the taker's suit.
 * Leading, a partner's "stop" is read through the shared trump verdict (no more trump leads).
 */
const DEF_34: Heuristic = {
  id: 'DEF-34', role: 'defense', phase: 'endgame', confidence: 'sourced',
  score(ctx, card) {
    if (ctx.trick.length === 0) {
      if (!isTrump(card) || card === 'T01') return null;
      const v = trumpVerdict(ctx);
      return v?.id === 'DEF-34' ? reason(this, v.why, -15) : null;
    }
    if (card !== 'EX' || keepExcuse(ctx) || defenceSure(ctx)) return null;
    const lead = ctx.trick.find((p) => p.card !== 'EX');
    if (!lead) return null;
    if (isTrump(lead.card) && isPartner(ctx, lead.seat)) {
      const n = myTrumps(ctx).length;
      if (firstDefenceTrumpLead(ctx) || !stopSender(ctx)) return null;
      return reason(this, `Signal FFT : l'Excuse sur la première entame atout de la défense veut dire « arrêtez l'atout ». Avec le Petit et seulement ${plural(n, 'atout')}, c'est ce qu'il vous faut : vos partenaires éviteront ensuite d'entamer atout.`, 10);
    }
    if (lead.seat === takerOf(ctx) && sideCard(lead.card)) {
      const s = suitOf(lead.card) as Suit;
      const rounds = completed(ctx).filter((t) => ledSuit(t.cards) === s).length;
      if (rounds > 1 || suitCards(ctx, s).length < 5) return null;
      return reason(this, `Dans le système FFT, l'Excuse sur la couleur du preneur signale « je tiens ${SUIT_NAMES[s]}, jouez atout ». Avec ${suitCards(ctx, s).length} cartes à ${SUIT_NAMES[s]}, vous la tenez.`, 6);
    }
    return null;
  },
};

/** The completed trick holding the defence's first trump lead, if any. */
function firstDefenceTrumpLead(ctx: PlayCtx) {
  return completed(ctx).find((t) => {
    const f = t.cards.find((p) => p.card !== 'EX');
    return f !== undefined && isTrump(f.card) && f.seat !== takerOf(ctx);
  });
}

/**
 * The partner who put the Excuse on the defence's first trump lead (FFT "stop trumps"), while that partner may hold
 * the Petit: not played, not in my hand, not known to be with the taker.
 */
function stopSignaller(ctx: PlayCtx): number | null {
  const t = firstDefenceTrumpLead(ctx);
  if (!t || !petitOut(ctx) || ctx.inf.knownHolders['T01'] === takerOf(ctx)) return null;
  const leader = t.cards.find((p) => p.card !== 'EX')!.seat;
  const ex = t.cards.find((p) => p.card === 'EX');
  return ex && ex.seat !== leader && isPartner(ctx, ex.seat) ? ex.seat : null;
}

/** I may send DEF-34's "stop": the Petit in hand with at most 5 trumps. */
function stopSender(ctx: PlayCtx): boolean {
  return ctx.info.hand.includes('T01') && myTrumps(ctx).length <= 5;
}

/** DEF-70: show the Excuse early, on a trick the defence cannot win — not as a lead. */
const DEF_70: Heuristic = {
  id: 'DEF-70', role: 'defense', phase: 'endgame', confidence: 'sourced',
  score(ctx, card) {
    if (card !== 'EX') return null;
    if (ctx.trick.length === 0) {
      // Before the MIS-05 window (≤ 4 cards), leading the Excuse hands the choice of suit to the next player.
      if (ctx.info.hand.length <= 4 || ctx.legal.length < 2) return null;
      const next = (ctx.info.seat + 1) % 4 === takerOf(ctx) ? takerName(ctx) : 'le joueur suivant';
      return reason(this, `N'entamez pas l'Excuse : ${next} choisirait alors la couleur à votre place. Placez-la plutôt sur un pli que la défense ne peut pas gagner.`, -6);
    }
    if (keepExcuse(ctx) || ctx.trickNo > EARLY) return null;
    // On a partner's first defence trump lead the Excuse means "stop trumps" (DEF-34): only its sender plays it there.
    const lead = ctx.trick.find((p) => p.card !== 'EX');
    if (lead && isTrump(lead.card) && isPartner(ctx, lead.seat) && !firstDefenceTrumpLead(ctx) && !stopSender(ctx)) {
      return reason(this, "Ne placez pas l'Excuse sur la première entame atout de la défense : vos partenaires le liraient comme « arrêtez l'atout » (signal FFT). Gardez-la pour un autre pli perdu.", -8);
    }
    const w = winningCard(ctx);
    if (!w || w.seat !== takerOf(ctx)) return null;
    if (ctx.legal.some((c) => c !== 'EX' && winsNow(ctx, c))) return null;
    if (ctx.seatPosition !== 3 && !isMaster(ctx, w.card)) return null;
    return reason(this, "Le preneur gagne ce pli : placez l'Excuse tôt. Elle ne vous coûte rien ici, et vos partenaires sauront combien d'oudlers a la défense.", 6);
  },
};

// ---------------------------------------------------------------------------------------------------------
// Leads: trumps

type TrumpVerdict = { kind: 'avoid' | 'lead'; id: string; why: string } | null;

/** One verdict on leading trumps (KB D-1 FFT school), shared by DEF-12/16/34/60/61 and DEF-31. */
function trumpVerdict(ctx: PlayCtx): TrumpVerdict {
  if (!takerCanTrump(ctx)) return null;
  const t = takerOf(ctx);
  const pg = takerPoignee(ctx);
  if (pg) {
    return { kind: 'avoid', id: 'DEF-61', why: `${capitalize(takerName(ctx))} a montré une poignée de ${pg.cards.length} atouts : tirer atout ne fait que vider la défense. Jouez vos couleurs.` };
  }
  const stop = stopSignaller(ctx);
  if (stop !== null) {
    return { kind: 'avoid', id: 'DEF-34', why: `${capitalize(partnerName(ctx, stop))} a mis l'Excuse sur la première entame atout de la défense : dans le système FFT, cela veut dire « arrêtez l'atout ». Il protège probablement le Petit avec peu d'atouts : n'entamez plus atout.` };
  }
  if (ctx.info.hand.includes('T01') || !petitOut(ctx)) return null;
  if (ctx.inf.knownHolders['T01'] === t) {
    return { kind: 'lead', id: 'DEF-60', why: `Le Petit était au chien : ${takerName(ctx)} l'a gardé. Chassez-le en jouant atout.` };
  }
  const ct = ctx.info.chienSeen.filter(isTrump).length;
  if (chienShown(ctx) && ct >= 3) {
    return { kind: 'avoid', id: 'DEF-60', why: `Le chien contenait ${ct} atouts : le preneur en a probablement beaucoup (poignée possible). Ne tirez pas atout : le Petit n'est pas tombé et, s'il est chez un partenaire, une entame atout l'exposerait.` };
  }
  const prot = myTrumps(ctx).filter((c) => rankOf(c) >= 19);
  if (prot.length === 0) {
    return { kind: 'avoid', id: 'DEF-16', why: "Sans le 19, le 20 ou le 21, n'entamez pas atout : le Petit n'est pas tombé et peut être chez un partenaire ; une entame atout risquerait de le faire tomber sous les atouts du preneur." };
  }
  if (chienShown(ctx) && ct <= 1 && myTrumps(ctx).length >= 4) {
    const chien = ct === 0 ? 'ne contenait aucun atout' : "ne contenait qu'un seul atout";
    return { kind: 'lead', id: 'DEF-60', why: `Le chien ${chien} : le preneur est probablement court à l'atout. Chassez le Petit : s'il est chez le preneur il devra tomber, s'il est chez un partenaire celui-ci pourra le jouer sous ${withArticle(prot[prot.length - 1])}.` };
  }
  if (defSeat(ctx) === 'fond' && myTrumps(ctx).length >= 6) {
    return { kind: 'lead', id: 'DEF-12', why: `Au fond avec ${myTrumps(ctx).length} atouts dont ${cardList(prot)}, vous protégez le Petit : entamez atout pour raccourcir le preneur. Il jouera en dernier, mais vos gros atouts restent derrière pour les tours suivants.` };
  }
  return null;
}

/** Trumps worth leading on a 'lead' verdict: small and medium ones, never the Petit, a big one or a master (DEF-27). */
function leadTrumpCandidate(ctx: PlayCtx, card: CardId): boolean {
  return isTrump(card) && card !== 'T01' && rankOf(card) < BIG && !isMaster(ctx, card);
}

function trumpLeadRule(id: string, weights: { avoid: number; lead: number }): Heuristic {
  return {
    id, role: 'defense', phase: 'lead', confidence: 'sourced',
    score(ctx, card) {
      if (!isTrump(card) || card === 'T01') return null;
      const v = trumpVerdict(ctx);
      if (!v || v.id !== id) return null;
      if (v.kind === 'avoid') return weights.avoid === 0 ? null : reason(this, v.why, weights.avoid);
      return weights.lead !== 0 && leadTrumpCandidate(ctx, card) ? reason(this, v.why, weights.lead) : null;
    },
  };
}

const DEF_16_AVOID = trumpLeadRule('DEF-16', { avoid: -15, lead: 0 });
const DEF_60 = trumpLeadRule('DEF-60', { avoid: -12, lead: 12 });
const DEF_61 = trumpLeadRule('DEF-61', { avoid: -12, lead: 0 });
const DEF_12 = trumpLeadRule('DEF-12', { avoid: 0, lead: 8 });

/**
 * DEF-31: FFT parity of the trump lead — odd = "≥ 7 trumps, play trumps", even = a mere proposal.
 * The computer partners do not read the parity, so the text states the convention without promising a reaction.
 */
const DEF_31: Heuristic = {
  id: 'DEF-31', role: 'defense', phase: 'lead', confidence: 'sourced',
  score(ctx, card) {
    if (trumpVerdict(ctx)?.kind !== 'lead' || !leadTrumpCandidate(ctx, card)) return null;
    const n = myTrumps(ctx).length;
    const odd = rankOf(card) % 2 === 1;
    if (odd !== n >= 7) return null;
    return reason(this, n >= 7
      ? `Dans le système FFT, entamer un atout impair signale au moins 7 atouts (« jouez atout ») : avec ${n} atouts, ${withArticle(card)} convient.`
      : `Dans le système FFT, entamer un atout impair signale au moins 7 atouts : avec ${n} atouts (moins de 7), préférez un atout pair comme ${withArticle(card)}.`, 4);
  },
};

/** DEF-59 (DEF-14/15): with the 21 but no other big trump and no Petit, cash the 21 early for a partner's Petit. */
function def59(ctx: PlayCtx): boolean {
  return ctx.info.hand.includes('T21') && petitOut(ctx) && ctx.trickNo <= 8 && trumpVerdict(ctx)?.kind !== 'avoid'
    && !myTrumps(ctx).some((c) => c !== 'T21' && rankOf(c) >= BIG) && takerCanTrump(ctx);
}

const DEF_59: Heuristic = {
  id: 'DEF-59', role: 'defense', phase: 'lead', confidence: 'sourced',
  score(ctx, card) {
    if (card !== 'T21' || !def59(ctx)) return null;
    return reason(this, "Vous avez le 21 sans autre gros atout et sans le Petit : jouez-le tôt. Un partenaire qui a le Petit pourra le glisser dessous, à l'abri.", 10);
  },
};

// ---------------------------------------------------------------------------------------------------------
// Leads: suits (negatives first; positives only on cards no negative rule discourages)

/** DEF-13: forbidden leads (opening a suit, or a big trump). */
const DEF_13: Heuristic = {
  id: 'DEF-13', role: 'defense', phase: 'lead', confidence: 'sourced',
  score(ctx, card) {
    if (card === 'EX' || !takerCanTrump(ctx)) return null;
    if (isTrump(card)) {
      if (rankOf(card) < BIG || mainForte(ctx) || def59(ctx)) return null;
      return reason(this, `N'entamez pas un gros atout comme ${withArticle(card)} sans être la main forte de la défense : il vaudra bien plus tard, joué derrière le preneur.`, -10);
    }
    const s = suitOf(card) as Suit;
    if (!unopened(ctx, s) || takerVoidIn(ctx, s)) return null;
    const cs = suitCards(ctx, s);
    const name = SUIT_NAMES[s];
    if (cs.length === 1) {
      return rankOf(card) === 14
        ? reason(this, `Votre Roi de ${name} est sec : ne l'entamez pas d'entrée. Gardez-le pour le charger sur un pli que la défense gagne à coup sûr.`, -12)
        : reason(this, `N'entamez pas un singleton (${withArticle(card)}) : cela n'aide pas la défense et ouvre la couleur pour le preneur.`, -12);
    }
    // KB DEF-10 names the Dame-Cavalier and Cavalier-Valet doubletons as a weak hand's lead; this specific rule
    // wins over DEF-13's general "Dame seconde" / "couleur menée par la Dame ou le Cavalier" (KB §4.8 has no ruling).
    if (honourDoubleton(cs) && weakHand(ctx)) return null;
    const K = holds(cs, 14);
    const Q = holds(cs, 13);
    const C = holds(cs, 12);
    if (cs.length === 2 && Q && !K) {
      return reason(this, `Dame seconde à ${name} : en ouvrant la couleur vous feriez tomber votre Dame sous le Roi du preneur. Attendez qu'on la joue vers vous.`, -10);
    }
    if (K && !Q && !C && (cs.length === 3 || cs.length === 4) && myTrumps(ctx).length < 6) {
      return reason(this, `Roi ${cs.length === 3 ? 'troisième' : 'quatrième'} sans autre honneur à ${name} : n'ouvrez pas cette couleur, attendez qu'elle vienne vers vous.`, -8);
    }
    if (!K && (Q || C) && !mainForte(ctx)) {
      return reason(this, `N'ouvrez pas ${name}, couleur menée par ${Q ? 'votre Dame' : 'votre Cavalier'} : vous affranchiriez les honneurs du preneur.`, -8);
    }
    if (cs.length >= 5 && !cs.some((c) => rankOf(c) >= 11) && myTrumps(ctx).length <= 4) {
      return reason(this, `Longue de ${cs.length} cartes sans honneur à ${name} et peu d'atouts : cette entame ne mène à rien et donne la main au preneur.`, -8);
    }
    return null;
  },
};

/** A suit MIS-07 speaks against: unopened, without Roi or Dame in my hand. */
function mis07Suit(ctx: PlayCtx, s: Suit): boolean {
  const cs = suitCards(ctx, s);
  return unopened(ctx, s) && !holds(cs, 14) && !holds(cs, 13);
}

/** MIS-07 (DEF-18): from fond or milieu, don't open a suit where you hold no honour — devant opens suits. */
const MIS_07: Heuristic = {
  id: 'MIS-07', role: 'defense', phase: 'lead', confidence: 'sourced',
  score(ctx, card) {
    if (!sideCard(card) || !takerCanTrump(ctx)) return null;
    const seat = defSeat(ctx);
    const s = suitOf(card) as Suit;
    if (seat === 'devant' || !unopened(ctx, s)) return null;
    if (!mis07Suit(ctx, s)) return null;
    // Only relative to a better lead: a suit MIS-07 does not target with a card no other negative lead rule
    // discourages. Without one (e.g. every suit honour-less and unopened), there is nothing better to open (DEF-10 then).
    const others = DISCOURAGING.filter((h) => h !== MIS_07);
    const better = [...sideSuits(ctx).entries()].some(([x, cs]) => !mis07Suit(ctx, x) && cs.some((c) => others.every((h) => (h.score(ctx, c)?.weight ?? 0) >= 0)));
    if (!better) return null;
    const after = seat === 'fond' ? 'jouera en dernier' : 'jouera après vous';
    return reason(this, `Vous êtes ${SEAT_TEXT[seat]} : n'ouvrez pas ${SUIT_NAMES[s]}, où vous n'avez ni Roi ni Dame. Le preneur ${after} et ferait ses honneurs intermédiaires ; laissez le joueur devant le preneur ouvrir les couleurs.`, -8);
  },
};

/** DEF-19 / MIS-09: don't return the taker's suit (it is probably his long suit). */
const DEF_19: Heuristic = {
  id: 'DEF-19', role: 'defense', phase: 'lead', confidence: 'sourced',
  score(ctx, card) {
    if (!sideCard(card) || !takerCanTrump(ctx)) return null;
    const s = suitOf(card) as Suit;
    if (!takerLedSuits(ctx).has(s) || takerVoidIn(ctx, s) || suitCards(ctx, s).length >= 5) return null;
    return reason(this, `Ne rejouez pas ${SUIT_NAMES[s]} : le preneur l'a entamé, c'est probablement sa longue, et vous l'aideriez à l'affranchir.`, -10);
  },
};

/** DEF-57: holding the Petit, don't lead a short suit (you would soon have to trump with weak trumps). */
const DEF_57: Heuristic = {
  id: 'DEF-57', role: 'defense', phase: 'lead', confidence: 'sourced',
  score(ctx, card) {
    if (!sideCard(card) || !ctx.info.hand.includes('T01') || !takerCanTrump(ctx)) return null;
    const s = suitOf(card) as Suit;
    const len = suitCards(ctx, s).length;
    if (len > 2 || takerVoidIn(ctx, s)) return null;
    return reason(this, `Vous avez le Petit : évitez d'entamer ${SUIT_NAMES[s]}, où vous n'avez ${len === 1 ? "qu'une carte" : `que ${len} cartes`}. Vous devriez bientôt couper, et le Petit se retrouverait exposé ; jouez plutôt dans la coupe du preneur.`, -8);
  },
};

/** MIS-15: read the chien before leading — a Roi seen there is the taker's; a suit heavy there is probably his long suit. */
const MIS_15: Heuristic = {
  id: 'MIS-15', role: 'defense', phase: 'lead', confidence: 'sourced',
  score(ctx, card) {
    if (!sideCard(card) || !chienShown(ctx) || !takerCanTrump(ctx)) return null;
    const s = suitOf(card) as Suit;
    const king = `${s}14`;
    if (ctx.inf.knownHolders[king] === takerOf(ctx) && !mainForte(ctx)) {
      return reason(this, `Le Roi de ${SUIT_NAMES[s]} était au chien : le preneur l'a gardé. N'entamez pas cette couleur, vous lui offririez un pli.`, -12);
    }
    const n = ctx.info.chienSeen.filter((c) => suitOf(c) === s).length;
    if (n >= 3 && unopened(ctx, s)) {
      return reason(this, `Le chien montrait ${n} cartes à ${SUIT_NAMES[s]} : c'est probablement la longue du preneur. Évitez de l'ouvrir.`, -6);
    }
    return null;
  },
};

const GEN_01 = GENERAL_HEURISTICS.find((h) => h.id === 'GEN-01')!;
const DISCOURAGING = [DEF_13, MIS_07, DEF_19, DEF_57, MIS_15, GEN_01];

/** Some negative lead rule speaks against `card`. */
function discouraged(ctx: PlayCtx, card: CardId): boolean {
  return DISCOURAGING.some((h) => (h.score(ctx, card)?.weight ?? 0) < 0);
}

/** DEF-23 (DEF-24, DEF-57): lead a small card into the taker's void — every ruff shortens his trumps. */
const DEF_23: Heuristic = {
  id: 'DEF-23', role: 'defense', phase: 'lead', confidence: 'sourced',
  score(ctx, card) {
    if (!sideCard(card)) return null;
    const s = suitOf(card) as Suit;
    if (!takerCanTrump(ctx)) {
      // No trump left with the taker: a suit he is void in is a sure trick for the defence, and he must discard.
      if (!takerVoidIn(ctx, s) || card !== lowest(suitCards(ctx, s))) return null;
      return reason(this, `${capitalize(takerName(ctx))} n'a plus ni ${SUIT_NAMES[s]} ni atout : entamez ${withArticle(card)}, le pli est à la défense et il devra se défausser.`, 15);
    }
    if (points(card) !== 0.5 || !takerVoidIn(ctx, s) || card !== lowest(suitCards(ctx, s)) || discouraged(ctx, card)) return null;
    const seat = defSeat(ctx);
    const twoForOne = seat === 'fond' ? '' : seat === 'devant'
      ? ' Vos deux partenaires jouent après lui et pourront surcouper (« 2 pour 1 »).'
      : ' Votre partenaire au fond joue après lui et pourra surcouper (« 2 pour 1 »).';
    const petit = ctx.info.hand.includes('T01') ? ' Avec le Petit en main, chaque atout qu\'il dépense l\'éloigne de votre Petit.' : '';
    return reason(this, `Jouez dans la coupe avec ${withArticle(card)} : ${takerName(ctx)} n'a plus de ${SUIT_NAMES[s]} et devra couper. Chaque coupe raccourcit ses atouts.${twoForOne}${petit}`, 12);
  },
};

/** DEF-11: priority lead in the suit of your Roi — the Roi itself when short (or K-Q, or ≥ 6 trumps), small when long. */
const DEF_11: Heuristic = {
  id: 'DEF-11', role: 'defense', phase: 'lead', confidence: 'sourced',
  score(ctx, card) {
    if (!sideCard(card) || !takerCanTrump(ctx)) return null;
    const s = suitOf(card) as Suit;
    const cs = suitCards(ctx, s);
    if (!unopened(ctx, s) || !holds(cs, 14) || cs.length < 2 || discouraged(ctx, card)) return null;
    const name = SUIT_NAMES[s];
    if (cs.length >= 5) {
      if (card !== lowest(cs)) return null;
      return reason(this, `Entamez la couleur de votre Roi : avec ${cs.length} cartes à ${name}, partez petit (${withArticle(card)}) et gardez le Roi pour plus tard.`, 10);
    }
    if (rankOf(card) !== 14) return null;
    const n = myTrumps(ctx).length;
    const shape = cs.length === 2 ? 'Roi second' : holds(cs, 13) ? 'Roi-Dame' : cs.length === 3 ? 'Roi troisième' : 'Roi quatrième';
    const why = n >= 6 ? `${shape}, et ${n} atouts` : shape;
    return reason(this, `Entamez le Roi de ${name} (${why}) : il fait probablement son pli tout de suite, avant que le preneur ne puisse le couper.`, 12);
  },
};

/** A doubleton of touching honours below the Roi: Dame-Cavalier or Cavalier-Valet. */
function honourDoubleton(cs: CardId[]): boolean {
  if (cs.length !== 2) return false;
  const [a, b] = cs.map(rankOf).sort((x, y) => y - x);
  return a <= 13 && b >= 11 && a - b === 1;
}

/**
 * The card a weak hand leads from a suit: the top of a touching honour doubleton; a 6–10 (FFT: denies Roi and
 * Dame) when it holds neither; else the lowest.
 */
function weakLeadCard(cs: CardId[]): CardId {
  if (honourDoubleton(cs)) return [...cs].sort((a, b) => rankOf(b) - rankOf(a))[0];
  const deny = cs.filter((c) => rankOf(c) >= 6 && rankOf(c) <= 10);
  return !holds(cs, 14) && !holds(cs, 13) && deny.length > 0 ? lowest(deny) : lowest(cs);
}

/** KB §6.2 D6 weak hand: few trumps (≤ 4, none of 16–21) and few points (honours worth ≤ 6, e.g. one Roi and a Valet). */
function weakHand(ctx: PlayCtx): boolean {
  const t = myTrumps(ctx);
  const honours = [...sideSuits(ctx).values()].flat().reduce((sum, c) => sum + (rankOf(c) >= 11 ? points(c) : 0), 0);
  return t.length <= 4 && !t.some((c) => rankOf(c) >= BIG) && honours <= 6;
}

/** DEF-10: a weak hand opens a short suit (2–3 cards, never a Roi suit), not a long one. */
const DEF_10: Heuristic = {
  id: 'DEF-10', role: 'defense', phase: 'lead', confidence: 'sourced',
  score(ctx, card) {
    if (!sideCard(card) || ctx.trickNo > EARLY || !weakHand(ctx) || !takerCanTrump(ctx)) return null;
    const options = [...sideSuits(ctx).entries()]
      .filter(([, cs]) => cs.length >= 2 && cs.length <= 3 && !holds(cs, 14)) // short suit, doubleton at best; Roi suits: DEF-11
      .map(([s, cs]) => ({ s, cs, c: weakLeadCard(cs) }))
      .filter((o) => !discouraged(ctx, o.c));
    if (options.length === 0) return null;
    const min = Math.min(...options.map((o) => o.cs.length));
    const mine = options.find((o) => o.c === card && o.cs.length === min);
    if (!mine) return null;
    const shortest = Math.min(...[...sideSuits(ctx).values()].map((cs) => cs.length)) === min;
    if (honourDoubleton(mine.cs)) {
      const next = mine.cs.find((c) => c !== card)!;
      return reason(this, `Main faible (${plural(myTrumps(ctx).length, 'atout')}, aucun gros atout, peu d'honneurs) : entamez votre doubleton ${cardList([card, next])} par le haut. ${rankOf(card) === 13 ? `Si le Roi prend votre Dame, votre Cavalier devient maître.` : `Les deux honneurs se suivent : chaque honneur adverse qui tombe dessus rapproche ${withArticle(next)} de la maîtrise.`}`, 6);
    }
    return reason(this, `Main faible (${plural(myTrumps(ctx).length, 'atout')}, aucun gros atout, peu d'honneurs) : entamez ${shortest ? 'votre couleur la plus courte' : 'une couleur courte'}, ${SUIT_NAMES[mine.s]} (${plural(min, 'carte')}), avec ${withArticle(card)}. Vous ne livrez pas de points et vous cherchez la coupe du preneur.`, 6);
  },
};

/** DEF-05 (DEF-04/38): a partner who led a Roi is the main forte — return his suit. */
const DEF_05: Heuristic = {
  id: 'DEF-05', role: 'defense', phase: 'lead', confidence: 'sourced',
  score(ctx, card) {
    if (!sideCard(card) || !takerCanTrump(ctx)) return null;
    const s = suitOf(card) as Suit;
    const leader = completed(ctx).map((t) => t.cards[0]).find((p) => p && isPartner(ctx, p.seat) && p.card === `${s}14`);
    if (!leader || card !== lowest(suitCards(ctx, s)) || discouraged(ctx, card)) return null;
    return reason(this, `${capitalize(partnerName(ctx, leader.seat))} a entamé le Roi de ${SUIT_NAMES[s]} : il se montre main forte. Suivez son plan, rejouez ${SUIT_NAMES[s]}.`, 8);
  },
};

/** DEF-22: rather than open a new suit, return one already opened (not the taker's: DEF-19 and the other lead rules). */
const DEF_22: Heuristic = {
  id: 'DEF-22', role: 'defense', phase: 'lead', confidence: 'sourced',
  score(ctx, card) {
    if (!sideCard(card) || points(card) >= 1.5 || !takerCanTrump(ctx)) return null;
    const s = suitOf(card) as Suit;
    if (unopened(ctx, s) || takerVoidIn(ctx, s) || card !== lowest(suitCards(ctx, s)) || discouraged(ctx, card)) return null;
    // A weak hand's short-suit lead names its own card (DEF-10, FFT code): one voice per suit.
    if (suitCards(ctx, s).some((c) => (DEF_10.score(ctx, c)?.weight ?? 0) > 0)) return null;
    const fresh = [...sideSuits(ctx).keys()].filter((x) => unopened(ctx, x));
    if (fresh.length === 0) return null;
    return reason(this, `Rejouez ${SUIT_NAMES[s]}, une couleur déjà ouverte, avec ${withArticle(card)} : ouvrir ${fresh.length > 1 ? 'une nouvelle couleur' : SUIT_NAMES[fresh[0]]} laisserait le preneur y faire ses honneurs intermédiaires.`, 4);
  },
};

/**
 * DEF-16 positive side: a small trump lead when no partner's Petit can be hurt (it has fallen, or I hold the 19,
 * 20 or 21 behind with at least 5 trumps) and every side lead is discouraged.
 */
const DEF_16: Heuristic = {
  id: 'DEF-16', role: 'defense', phase: 'lead', confidence: 'sourced',
  score(ctx, card) {
    const avoid = DEF_16_AVOID.score(ctx, card);
    if (avoid) return avoid;
    if (!leadTrumpCandidate(ctx, card) || !takerCanTrump(ctx) || trumpVerdict(ctx) !== null || ctx.info.hand.includes('T01')) return null;
    const prot = myTrumps(ctx).filter((c) => rankOf(c) >= 19);
    const safe = !petitOut(ctx) ? 'Le Petit est tombé' : prot.length > 0 && myTrumps(ctx).length >= 5 ? `Avec ${cardList(prot)} derrière, une entame atout ne met pas en danger le Petit d'un partenaire` : null;
    if (!safe) return null;
    const side = ctx.info.hand.filter(sideCard);
    if (side.length === 0 || !side.every((c) => discouraged(ctx, c))) return null;
    const low = ctx.info.hand.filter((c) => leadTrumpCandidate(ctx, c)).sort((a, b) => rankOf(a) - rankOf(b))[0];
    if (card !== low) return null;
    // [OWN] reading of DEF-16 (KB D-1 records the trump-lead dispute): disputed, so it counts half.
    const what = rankOf(card) <= 10 ? `un petit atout, ${withArticle(card)}` : `atout avec ${withArticle(card)}, le plus bas que vous puissiez entamer`;
    return { ...reason(this, `${safe}, et toutes vos entames à la couleur sont déconseillées ici : entamez ${what}. Chaque tour d'atout use ceux du preneur.`, 4), confidence: 'disputed' };
  },
};

/** DEF-18: devant is the seat that opens new suits (the taker must commit before two defenders). */
const DEF_18: Heuristic = {
  id: 'DEF-18', role: 'defense', phase: 'lead', confidence: 'disputed',
  score(ctx, card) {
    if (!sideCard(card) || defSeat(ctx) !== 'devant' || !takerCanTrump(ctx)) return null;
    const s = suitOf(card) as Suit;
    const cs = suitCards(ctx, s);
    if (!unopened(ctx, s) || holds(cs, 14) || holds(cs, 13) || card !== lowest(cs) || discouraged(ctx, card)) return null;
    return reason(this, `Vous jouez juste avant le preneur : c'est à vous d'ouvrir les couleurs. Avec ${withArticle(card)}, le preneur doit s'engager avant vos deux partenaires.`, 5);
  },
};

/** DEF-30: FFT lead code — As to 5 promises the Roi or the Dame, 6 to 10 denies both (not from devant, KB D-2). */
const DEF_30: Heuristic = {
  id: 'DEF-30', role: 'defense', phase: 'lead', confidence: 'sourced',
  score(ctx, card) {
    if (!sideCard(card) || defSeat(ctx) === 'devant' || !takerCanTrump(ctx) || discouraged(ctx, card)) return null;
    const s = suitOf(card) as Suit;
    const cs = suitCards(ctx, s);
    const honour = holds(cs, 14) || holds(cs, 13);
    const r = rankOf(card);
    if (honour ? r > 5 : r < 6 || r > 10) return null;
    return reason(this, honour
      ? `Dans le système FFT, une entame de l'As au 5 promet le Roi ou la Dame : c'est ce que signale ${withArticle(card)}.`
      : `Dans le système FFT, une entame du 6 au 10 nie le Roi et la Dame : c'est ce que signale ${withArticle(card)}.`, 4);
  },
};

export const DEFENSE_HEURISTICS: Heuristic[] = [
  // following
  DEF_47, MIS_11, MIS_10, GEN_06, DEF_20, DEF_55, MIS_13, DEF_28, DEF_25, DEF_26, DEF_33, DEF_45,
  // Excuse
  DEF_72, DEF_71, DEF_34, DEF_70,
  // trump leads
  DEF_16, DEF_60, DEF_61, DEF_12, DEF_31, DEF_59,
  // suit leads
  DEF_13, MIS_07, DEF_19, DEF_57, MIS_15, DEF_23, DEF_11, DEF_10, DEF_05, DEF_22, DEF_18, DEF_30,
];
