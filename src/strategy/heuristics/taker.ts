import { type CardId, type Suit, isTrump, points, rankOf, suitOf } from '../../engine/cards';
import { MULT } from '../../engine/scoring';
import { capitalize, cardList, frList, withArticle } from '../fr';
import { GENERAL_HEURISTICS } from './general';
import type { Heuristic, PlayCtx } from './index';
import {
  type OppTrumps, SUIT_NAMES, chelemStillPossible, fmtPts, isMaster, longSuit, masterTrumps, myTrumps, oppTrumps,
  oppTrumpsText, opponents, plural, reason, seatLabel, sideLosers, sideSuits, trickPoints, uncontrolledSuits, winRisk, winsNow,
} from './util';

// Taker card-play heuristics (KB §3.2 TKR-xx, §7 MIS-06).
//
// Weight scale (shared with general.ts and defense.ts):
//   strong recommendation ±30..50 · normal ±10..25 · nudge ±3..8.
// A heuristic returns null for cards it has no opinion about.
//
// Not encoded (pure plans or no single-card signal): TKR-09, TKR-10, TKR-11, TKR-16/17 (announcements,
// see announce.ts), TKR-19, TKR-20, TKR-21.

const ENDGAME_FROM = 13; // last 6 tricks

/** Trumps the defence may still hold (never counts trumps that can only be in an unseen chien). */
function out(ctx: PlayCtx): number {
  return oppTrumps(ctx).n;
}

/** My trumps after the écart: those in hand plus those I have played. */
function trumpsAtStart(ctx: PlayCtx): number {
  const played = ctx.info.tricks.flatMap((t) => t.cards).filter((p) => p.seat === ctx.info.seat && isTrump(p.card)).length;
  return myTrumps(ctx).length + played;
}

/**
 * Petit unprotected (KB §6.1 T7): at most 5 trumps after the écart (Petit included), or now no more trumps
 * than one defender probably holds.
 */
function petitThreatened(ctx: PlayCtx): boolean {
  const t = oppTrumps(ctx);
  return ctx.info.hand.includes('T01') && t.n > 0 && (trumpsAtStart(ctx) <= 5 || myTrumps(ctx).length <= t.perHolder);
}

/** Trump control: at least twice the trumps of a defender holding his share (KB TKR-06: ~4 each; §6.1 T1). */
function trumpControl(ctx: PlayCtx, t: OppTrumps): boolean {
  return myTrumps(ctx).length >= 2 * t.perHolder;
}

/** GEN-10 closing condition (no hedging needed then). */
function canClose(ctx: PlayCtx): boolean {
  return masterTrumps(ctx).length >= out(ctx) && sideLosers(ctx).length === 0;
}

/**
 * One verdict on leading trumps now, so TKR-01/04/05/06/07/15 never argue on the same card:
 * 'draw' (TKR-01, then TKR-04/06/15 pick the trump), 'losers' (TKR-05), 'suits' (TKR-07), null (no opinion).
 */
function trumpPlan(ctx: PlayCtx): 'draw' | 'losers' | 'suits' | null {
  const t = oppTrumps(ctx);
  if (t.n === 0) return null;
  if (canClose(ctx)) return 'draw';
  const control = trumpControl(ctx, t);
  if (!control) return sideLosers(ctx).length > 0 ? 'losers' : null;
  return uncontrolledSuits(ctx).length > 0 ? 'suits' : 'draw';
}

function perDefenderText(t: OppTrumps): string {
  return t.holders.length > 1 && t.n > t.holders.length ? `, soit environ ${t.perHolder} par défenseur s'ils sont répartis` : '';
}

function myPoignee(ctx: PlayCtx): boolean {
  return ctx.info.poignees.some((p) => p.seat === ctx.info.seat);
}

/** TKR-15's condition: Petit out, ≥ 3 master trumps, no poignée of mine (TKR-06 rules then). */
function huntingPetit(ctx: PlayCtx): boolean {
  return !ctx.info.hand.includes('T01') && ctx.inf.oudlersOut.includes('T01') && masterTrumps(ctx).length >= 3 && !myPoignee(ctx);
}

const GEN_01 = GENERAL_HEURISTICS.find((h) => h.id === 'GEN-01')!;

function suitNames(suits: Suit[]): string {
  return frList(suits.map((s) => SUIT_NAMES[s]));
}

function petitAuBout(ctx: PlayCtx): number {
  return 10 * (ctx.info.contract ? MULT[ctx.info.contract] : 1);
}

/** TKR-01: strong trumps + every suit held → draw trumps. */
const TKR_01: Heuristic = {
  id: 'TKR-01', role: 'taker', phase: 'lead', confidence: 'sourced',
  score(ctx, card) {
    if (!isTrump(card) || card === 'T01' || trumpPlan(ctx) !== 'draw') return null;
    // Which trump to draw with is TKR-04/TKR-06's call: no support for a trump they hold back.
    if ((TKR_04.score(ctx, card)?.weight ?? 0) < 0 || (TKR_06.score(ctx, card)?.weight ?? 0) < 0) return null;
    const t = oppTrumps(ctx);
    return reason(this, `Main forte : vous avez ${myTrumps(ctx).length} atouts et ${oppTrumpsText(t)}${perDefenderText(t)} ; chacune de vos couleurs est tenue par une carte maîtresse. Tirez atout pour vider la défense.`, 18);
  },
};

/** TKR-02 / MIS-04: don't open by cashing masters in short suits — they are entries. */
const TKR_02: Heuristic = {
  id: 'TKR-02', role: 'taker', phase: 'lead', confidence: 'sourced',
  score(ctx, card) {
    if (card === 'EX' || isTrump(card) || out(ctx) === 0 || ctx.trickNo > 9 || !isMaster(ctx, card)) return null;
    const suit = suitOf(card) as Suit;
    const len = sideSuits(ctx).get(suit)?.length ?? 0;
    if (suit === longSuit(ctx) || len <= 2) return null; // long suit: TKR-03; short honour holdings: TKR-08
    const losers = sideLosers(ctx);
    if (losers.length === 0) return null;
    return reason(this, `Ne commencez pas par encaisser vos maîtres : ${withArticle(card)} est une entrée. Gardez cette entrée pour reprendre la main après avoir purgé vos perdantes (${cardList(losers.slice(0, 3))}).`, -8);
  },
};

/** TKR-03 (+ TKR-01 weak-trump branch): run the long suit to strip the defence's trumps. */
const TKR_03: Heuristic = {
  id: 'TKR-03', role: 'taker', phase: 'lead', confidence: 'sourced',
  score(ctx, card) {
    if (card === 'EX' || isTrump(card) || out(ctx) === 0 || trumpPlan(ctx) === 'draw') return null;
    const suit = longSuit(ctx);
    if (suit === null || suitOf(card) !== suit || (GEN_01.score(ctx, card)?.weight ?? 0) < 0) return null;
    const cards = sideSuits(ctx).get(suit)!;
    const master = cards.find((c) => isMaster(ctx, c));
    const lowest = [...cards].sort((a, b) => rankOf(a) - rankOf(b))[0];
    let w = 15;
    let how = '';
    if (master === card) [w, how] = [18, ` Commencez par ${withArticle(card)}, maître, tant que tout le monde fournit.`];
    else if (!master && card === lowest) [w, how] = [18, ` Commencez par la plus petite, ${withArticle(card)} : vous n'en avez pas la maîtresse.`];
    return reason(this, `Jouez votre longue à ${SUIT_NAMES[suit]} (${cards.length} cartes) : chaque tour oblige la défense à couper ou à se défausser, et vos petites cartes deviennent maîtresses.${how}`, w);
  },
};

/** TKR-04: with no master run long enough, lead a middle trump "to see" before committing the big ones. */
const TKR_04: Heuristic = {
  id: 'TKR-04', role: 'taker', phase: 'lead', confidence: 'sourced',
  score(ctx, card) {
    if (!isTrump(card) || card === 'T01' || trumpPlan(ctx) !== 'draw' || canClose(ctx)) return null;
    if (myPoignee(ctx) || huntingPetit(ctx)) return null; // TKR-06, TKR-15
    const masters = masterTrumps(ctx);
    if (masters.includes(card)) {
      return reason(this, `Ne sortez pas encore ${withArticle(card)} : ${oppTrumpsText(oppTrumps(ctx))} et vos maîtres ne suffisent pas à tous les tirer. Jouez d'abord un atout moyen pour voir comment ils sont répartis.`, -8);
    }
    const r = rankOf(card);
    if (r < 10 || r > 13) return null;
    return reason(this, `${capitalize(withArticle(card))} est un atout moyen : jouez-le « pour voir » et gardez vos gros atouts pour la suite.`, 6);
  },
};

/**
 * The side card to lead while purging `suits` (TKR-05 losers, TKR-07 unheld suits): the lowest card of the shortest
 * such suit. Not with a long suit to run (TKR-03 then), never a master (an entry, TKR-02), never from a Roi kept
 * as an entry (TKR-08), and not in a suit where a defender is void (GEN-01: he ruffs, or discards his points).
 */
function purgeCard(ctx: PlayCtx, suits: Suit[]): { card: CardId; suit: Suit; len: number } | null {
  // With 4 cards or fewer the Excuse must be placed first (MIS-05).
  if (longSuit(ctx) !== null || (ctx.info.hand.includes('EX') && ctx.info.hand.length <= 4)) return null;
  const opts = suits
    .map((s) => ({ suit: s, cards: sideSuits(ctx).get(s) ?? [] }))
    .filter(({ suit, cards }) => cards.length > 0 && !(cards.length <= 2 && cards.some((c) => rankOf(c) === 14))
      && !opponents(ctx).some((o) => ctx.inf.voids[o]?.has(suit)))
    .map(({ suit, cards }) => ({ suit, len: cards.length, card: [...cards].sort((a, b) => rankOf(a) - rankOf(b))[0] }))
    .filter((o) => !isMaster(ctx, o.card))
    .map((o) => ({ ...o, honours: (sideSuits(ctx).get(o.suit) ?? []).filter((c) => rankOf(c) >= 11).length }))
    .sort((a, b) => a.len - b.len || a.honours - b.honours || points(a.card) - points(b.card));
  return opts[0] ?? null;
}

function purgeText(o: { card: CardId; suit: Suit; len: number }): string {
  return o.len === 1
    ? `jouez ${withArticle(o.card)}, votre seule carte à ${SUIT_NAMES[o.suit]}`
    : `jouez ${withArticle(o.card)}, la plus petite de votre couleur la plus courte à purger (${SUIT_NAMES[o.suit]}, ${o.len} cartes)`;
}

/** TKR-05: never draw trumps with fewer trumps than the defence while side losers remain; purge them first. */
const TKR_05: Heuristic = {
  id: 'TKR-05', role: 'taker', phase: 'lead', confidence: 'sourced',
  score(ctx, card) {
    if (trumpPlan(ctx) !== 'losers') return null;
    if (!isTrump(card)) {
      if (myTrumps(ctx).length === 0) return null;
      const losers = [...new Set(sideLosers(ctx).map((c) => suitOf(c) as Suit))];
      const o = purgeCard(ctx, losers);
      if (!o || o.card !== card) return null;
      return reason(this, `Vous avez ${plural(myTrumps(ctx).length, 'atout')} et ${oppTrumpsText(oppTrumps(ctx))} : pas assez pour tirer atout. Purgez d'abord vos perdantes : ${purgeText(o)}.`, 8);
    }
    const t = oppTrumps(ctx);
    const losers = sideLosers(ctx);
    return reason(this, `Vous avez ${myTrumps(ctx).length} atouts et ${oppTrumpsText(t)}${perDefenderText(t)} : pas assez pour les épuiser et garder des coupes. Purgez d'abord vos perdantes (${cardList(losers.slice(0, 3))}) avant de tirer atout.`, -20);
  },
};

/** TKR-06: after showing a poignée, lead under the masters until the defence's big trumps have fallen. */
const TKR_06: Heuristic = {
  id: 'TKR-06', role: 'taker', phase: 'lead', confidence: 'sourced',
  score(ctx, card) {
    if (!isTrump(card) || card === 'T01' || trumpPlan(ctx) !== 'draw' || canClose(ctx) || !myPoignee(ctx)) return null;
    const mine = myTrumps(ctx);
    const top4 = [...mine, ...ctx.inf.unseen.filter(isTrump)].sort((a, b) => rankOf(b) - rankOf(a)).slice(0, 4);
    const held = top4.filter((c) => mine.includes(c));
    if (held.length === 0) return null;
    let seq = 0;
    while (seq < top4.length && mine.includes(top4[seq])) seq++;
    const need = seq >= 4 ? 0 : seq === 3 ? 1 : seq === 2 ? 2 : 3;
    const done = ctx.info.tricks.filter((t) => t.winner !== null && t.leader === ctx.info.seat && t.cards[0] && isTrump(t.cards[0].card)).length;
    const master = isMaster(ctx, card);
    if (done < need) {
      const w = master ? -10 : 10;
      return reason(this, `Poignée montrée : comptez jusqu'à 4 atouts par défenseur. Parmi les 4 plus gros atouts restants vous tenez ${cardList(held)} : jouez encore ${need - done} fois sous vos maîtres pour faire tomber les leurs.`, w);
    }
    return master ? reason(this, `Poignée montrée, et vous avez assez joué sous vos maîtres : tirez maintenant avec ${withArticle(card)}.`, 10) : null;
  },
};

/** TKR-07: don't draw trumps while a side suit is unprotected, even with many trumps; purge it first. */
const TKR_07: Heuristic = {
  id: 'TKR-07', role: 'taker', phase: 'lead', confidence: 'sourced',
  score(ctx, card) {
    if (trumpPlan(ctx) !== 'suits') return null;
    const unc = uncontrolledSuits(ctx);
    if (!isTrump(card)) {
      const o = purgeCard(ctx, unc);
      if (!o || o.card !== card) return null;
      return reason(this, `Vous ne tenez pas ${SUIT_NAMES[o.suit]} : purgez cette couleur avant de tirer atout. ${capitalize(purgeText(o))}.`, 8);
    }
    return reason(this, `Vous ne tenez pas ${suitNames(unc)} : tirer atout maintenant laisserait la défense se défausser de ses points sans risque. Purgez d'abord ${unc.length > 1 ? 'ces couleurs' : 'cette couleur'}.`, -12);
  },
};

/** TKR-08: don't lead a singleton King or from an honour doubleton — they are entries. */
const TKR_08: Heuristic = {
  id: 'TKR-08', role: 'taker', phase: 'lead', confidence: 'sourced',
  score(ctx, card) {
    if (card === 'EX' || isTrump(card) || out(ctx) === 0 || ctx.trickNo > 9) return null;
    const cards = sideSuits(ctx).get(suitOf(card) as Suit)!;
    // KB names the singleton Roi and the honour doubleton; a Dame without her Roi is no reliable entry (GEN-09).
    if (cards.length > 2 || !cards.some((c) => rankOf(c) === 14)) return null;
    const text = cards.length === 1
      ? `${capitalize(withArticle(card))} sec est une entrée : ne l'entamez pas, gardez-le pour reprendre la main plus tard.`
      : `${capitalize(cardList(cards))} forment un doubleton d'honneur : n'entamez pas cette couleur, gardez le Roi comme entrée pour reprendre la main plus tard.`;
    return reason(this, text, -10);
  },
};

/** TKR-12: taker plays the Excuse early, ideally on a trick he cannot win anyway. */
const TKR_12: Heuristic = {
  id: 'TKR-12', role: 'taker', phase: 'follow', confidence: 'sourced',
  score(ctx, card) {
    if (card !== 'EX' || chelemStillPossible(ctx)) return null;
    const others = ctx.legal.filter((c) => c !== 'EX');
    if (others.length === 0 || others.some((c) => winsNow(ctx, c))) return null;
    const cheapest = [...others].sort((a, b) => points(a) - points(b))[0];
    if (points(cheapest) >= 1.5) {
      return reason(this, `Vous ne pouvez pas gagner ce pli et toute autre carte vous coûterait au moins ${withArticle(cheapest)} (${fmtPts(points(cheapest))}) : jouez l'Excuse, elle reste dans votre camp.`, 25);
    }
    const trumpLead = isTrump(ctx.trick.find((p) => p.card !== 'EX')?.card ?? '');
    if (trumpLead && isTrump(cheapest)) {
      return reason(this, "Entame atout de la défense que vous ne pouvez pas prendre : placez l'Excuse plutôt que de gaspiller un atout.", 15);
    }
    return reason(this, "Vous ne pouvez pas gagner ce pli : c'est le bon moment pour placer l'Excuse gratuitement (ne la gardez jamais pour la fin).", 12);
  },
};

/** TKR-13: Petit au bout only when safe — with no trump left in defence, keep the Petit for the last trick. */
const TKR_13: Heuristic = {
  id: 'TKR-13', role: 'taker', phase: 'endgame', confidence: 'sourced',
  score(ctx, card) {
    if (card !== 'T01' || ctx.trickNo < ENDGAME_FROM || ctx.trickNo >= 18 || out(ctx) > 0 || chelemStillPossible(ctx)) return null;
    return reason(this, `La défense n'a plus d'atout : le Petit ne peut plus être pris. Gardez-le pour le dernier pli (Petit au bout, ${petitAuBout(ctx)} points).`, -20);
  },
};

/** TKR-14: an unprotected Petit is secured early — ruff with it when nobody behind can over-ruff; never lead it into trumps. */
const TKR_14: Heuristic = {
  id: 'TKR-14', role: 'taker', phase: 'endgame', confidence: 'own',
  score(ctx, card) {
    if (card !== 'T01' || out(ctx) === 0) return null;
    if (ctx.trick.length === 0) {
      return reason(this, `N'entamez pas le Petit : ${oppTrumpsText(oppTrumps(ctx))}, et n'importe lequel le prendrait.`, -40);
    }
    if (!winsNow(ctx, card)) return null;
    const risk = winRisk(ctx, card);
    if (risk.kind === 'threat') {
      return reason(this, `Ne coupez pas avec le Petit : ${seatLabel(ctx, risk.seat)} n'a plus de cette couleur et peut surcouper.`, -30);
    }
    // Only a sure ruff is recommended: an opponent behind may still over-ruff otherwise.
    if (risk.kind === 'possible') {
      return reason(this, "Ne risquez pas le Petit : un joueur après vous peut peut-être encore surcouper. Coupez-le seulement quand personne derrière ne le peut.", -5);
    }
    if (!petitThreatened(ctx)) return null;
    const why = `Votre Petit est peu protégé (${plural(myTrumps(ctx).length, 'atout')} en main, et ${oppTrumpsText(oppTrumps(ctx))})`;
    return reason(this, `${why} : coupez avec lui maintenant, personne après vous ne peut surcouper. Vous sauvez l'oudler dans un pli de ${fmtPts(trickPoints(ctx) + 4.5)}.`, 40);
  },
};

/** TKR-15: without the Petit but with the top trumps and safe side suits, hunt the Petit. */
const TKR_15: Heuristic = {
  id: 'TKR-15', role: 'taker', phase: 'lead', confidence: 'sourced',
  score(ctx, card) {
    if (!isTrump(card) || trumpPlan(ctx) !== 'draw' || !huntingPetit(ctx)) return null;
    const masters = masterTrumps(ctx);
    if (!masters.includes(card)) return null;
    return reason(this, `Le Petit n'est pas tombé et vous tenez ${cardList(masters)} : chassez-le avec vos atouts maîtres, vos couleurs sont sûres.`, 15);
  },
};

/** TKR-18: during a chelem, the Excuse is kept for the last trick (it wins it) and the Petit goes at trick 17. */
const TKR_18: Heuristic = {
  id: 'TKR-18', role: 'taker', phase: 'endgame', confidence: 'sourced',
  score(ctx, card) {
    if (!chelemStillPossible(ctx) || !ctx.info.hand.includes('EX')) return null;
    if (card === 'EX' && ctx.trickNo < 18) {
      return reason(this, "Chelem en cours : gardez l'Excuse pour le dernier pli, elle le gagne.", -50);
    }
    if (card === 'T01' && ctx.trickNo === 17) {
      return reason(this, "Chelem : jouez le Petit à l'avant-dernier pli, il compte alors comme Petit au bout.", 30);
    }
    return null;
  },
};

/** MIS-06: don't chase Petit au bout when trumps are still out — cash the Petit when it wins safely. */
const MIS_06: Heuristic = {
  id: 'MIS-06', role: 'taker', phase: 'endgame', confidence: 'sourced',
  score(ctx, card) {
    if (card !== 'T01' || ctx.trickNo < ENDGAME_FROM || ctx.trickNo >= 18 || out(ctx) === 0) return null;
    if (petitThreatened(ctx) || chelemStillPossible(ctx) || !winsNow(ctx, card) || winRisk(ctx, card).kind !== 'sure') return null;
    return reason(this, `${capitalize(oppTrumpsText(oppTrumps(ctx)))} : prenez ce pli avec le Petit maintenant. Le Petit au bout ne rapporte que ${petitAuBout(ctx)} points, et s'il est pris la défense gagne la prime et l'oudler.`, 25);
  },
};

export const TAKER_HEURISTICS: Heuristic[] = [
  TKR_01, TKR_02, TKR_03, TKR_04, TKR_05, TKR_06, TKR_07, TKR_08, TKR_12, TKR_13, TKR_14, TKR_15, TKR_18, MIS_06,
];

