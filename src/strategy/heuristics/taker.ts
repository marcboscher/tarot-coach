import { type CardId, type Suit, isTrump, points, rankOf, suitOf } from '../../engine/cards';
import { MULT } from '../../engine/scoring';
import { capitalize, cardList, frList, withArticle } from '../fr';
import type { Heuristic, PlayCtx } from './index';
import {
  SUIT_NAMES, chelemInProgress, fmtPts, isMaster, longSuit, masterTrumps, myTrumps, plural, reason,
  seatLabel, sideLosers, sideSuits, trickPoints, uncontrolledSuits, winRisk, winsNow,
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

function out(ctx: PlayCtx): number {
  return ctx.inf.trumpsOut;
}

/** Petit with few trumps around it (KB §6.1 T7): at most 5 trumps, or no more than the trumps still out. */
function petitThreatened(ctx: PlayCtx): boolean {
  const n = myTrumps(ctx).length;
  return ctx.info.hand.includes('T01') && out(ctx) > 0 && (n <= 5 || n <= out(ctx));
}

/** Strong-hand test of TKR-01: more trumps than the defence and every side suit headed by a master. */
function drawTrumpsNow(ctx: PlayCtx): boolean {
  return myTrumps(ctx).length > out(ctx) && uncontrolledSuits(ctx).length === 0;
}

/** GEN-10 closing condition (no hedging needed then). */
function canClose(ctx: PlayCtx): boolean {
  return masterTrumps(ctx).length >= out(ctx) && sideLosers(ctx).length === 0;
}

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
    if (!isTrump(card) || card === 'T01' || out(ctx) === 0 || !drawTrumpsNow(ctx)) return null;
    return reason(this, `Main forte : ${myTrumps(ctx).length} atouts contre ${out(ctx)} dehors, et chacune de vos couleurs est tenue par une carte maîtresse. Tirez atout pour vider la défense.`, 18);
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
    if (card === 'EX' || isTrump(card) || out(ctx) === 0 || drawTrumpsNow(ctx)) return null;
    const suit = longSuit(ctx);
    if (suit === null || suitOf(card) !== suit) return null;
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
    if (!isTrump(card) || card === 'T01' || out(ctx) === 0 || canClose(ctx)) return null;
    if (ctx.info.poignees.some((p) => p.seat === ctx.info.seat)) return null; // TKR-06
    const masters = masterTrumps(ctx);
    if (masters.length >= out(ctx)) return null;
    if (masters.includes(card)) {
      return reason(this, `Ne sortez pas ${withArticle(card)} d'entrée : il reste ${plural(out(ctx), 'atout')} dehors. Jouez d'abord un atout moyen pour voir où ils sont.`, -8);
    }
    const r = rankOf(card);
    if (r < 10 || r > 15) return null;
    return reason(this, `${capitalize(withArticle(card))} est un atout moyen : jouez-le « pour voir » et gardez vos gros atouts pour la suite.`, 6);
  },
};

/** TKR-05: never draw trumps with fewer trumps than the defence while side losers remain. */
const TKR_05: Heuristic = {
  id: 'TKR-05', role: 'taker', phase: 'lead', confidence: 'sourced',
  score(ctx, card) {
    if (!isTrump(card) || out(ctx) === 0) return null;
    const n = myTrumps(ctx).length;
    const losers = sideLosers(ctx);
    if (n > out(ctx) || losers.length === 0) return null;
    return reason(this, `Vous avez ${n} atouts contre ${out(ctx)} dehors : en tirant atout maintenant, vous n'en aurez plus pour couper avant d'avoir purgé vos perdantes (${cardList(losers.slice(0, 3))}).`, -25);
  },
};

/** TKR-06: after showing a poignée, lead under the masters until the defence's big trumps have fallen. */
const TKR_06: Heuristic = {
  id: 'TKR-06', role: 'taker', phase: 'lead', confidence: 'sourced',
  score(ctx, card) {
    if (!isTrump(card) || card === 'T01' || out(ctx) === 0) return null;
    if (!ctx.info.poignees.some((p) => p.seat === ctx.info.seat)) return null;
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

/** TKR-07: don't draw trumps while a side suit is unprotected, even with many trumps. */
const TKR_07: Heuristic = {
  id: 'TKR-07', role: 'taker', phase: 'lead', confidence: 'sourced',
  score(ctx, card) {
    if (!isTrump(card) || out(ctx) === 0) return null;
    const unc = uncontrolledSuits(ctx);
    if (myTrumps(ctx).length <= out(ctx) || unc.length === 0) return null; // few trumps: TKR-05
    return reason(this, `Vous ne tenez pas ${suitNames(unc)} : tirer atout maintenant laisserait la défense se défausser de ses points sans risque. Purgez d'abord ${unc.length > 1 ? 'ces couleurs' : 'cette couleur'}.`, -12);
  },
};

/** TKR-08: don't lead a singleton King or from an honour doubleton — they are entries. */
const TKR_08: Heuristic = {
  id: 'TKR-08', role: 'taker', phase: 'lead', confidence: 'sourced',
  score(ctx, card) {
    if (card === 'EX' || isTrump(card) || out(ctx) === 0 || ctx.trickNo > 9) return null;
    const cards = sideSuits(ctx).get(suitOf(card) as Suit)!;
    if (cards.length > 2 || !cards.some((c) => rankOf(c) >= 13)) return null;
    const text = cards.length === 1
      ? `${capitalize(withArticle(card))} sec est une entrée : ne l'entamez pas, gardez-le pour reprendre la main plus tard.`
      : `${capitalize(cardList(cards))} forment un doubleton d'honneur : n'entamez pas cette couleur, gardez-la comme entrée pour reprendre la main plus tard.`;
    return reason(this, text, -10);
  },
};

/** TKR-12: taker plays the Excuse early, ideally on a trick he cannot win anyway. */
const TKR_12: Heuristic = {
  id: 'TKR-12', role: 'taker', phase: 'follow', confidence: 'sourced',
  score(ctx, card) {
    if (card !== 'EX' || chelemInProgress(ctx)) return null;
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
    if (card !== 'T01' || ctx.trickNo < ENDGAME_FROM || ctx.trickNo >= 18 || out(ctx) > 0 || chelemInProgress(ctx)) return null;
    return reason(this, `Plus aucun atout dehors : le Petit ne peut plus être pris. Gardez-le pour le dernier pli (Petit au bout, ${petitAuBout(ctx)} points).`, -20);
  },
};

/** TKR-14: an unprotected Petit is secured early — ruff with it when nobody behind can over-ruff; never lead it into trumps. */
const TKR_14: Heuristic = {
  id: 'TKR-14', role: 'taker', phase: 'endgame', confidence: 'own',
  score(ctx, card) {
    if (card !== 'T01' || out(ctx) === 0) return null;
    if (ctx.trick.length === 0) {
      return reason(this, `N'entamez pas le Petit : il reste ${plural(out(ctx), 'atout')} dehors et n'importe lequel le prendrait.`, -40);
    }
    if (!petitThreatened(ctx) || !winsNow(ctx, card)) return null;
    const why = `Votre Petit est peu protégé (${myTrumps(ctx).length} atouts contre ${out(ctx)} dehors)`;
    const pts = trickPoints(ctx);
    const risk = winRisk(ctx, card);
    if (risk.kind === 'sure') {
      return reason(this, `${why} : coupez avec lui maintenant, personne après vous ne peut surcouper. Vous sauvez l'oudler dans un pli de ${fmtPts(pts + 4.5)}.`, 40);
    }
    if (risk.kind === 'threat') {
      return reason(this, `Ne coupez pas avec le Petit : ${seatLabel(ctx, risk.seat)} n'a plus de cette couleur et peut surcouper.`, -30);
    }
    return reason(this, `${why} : coupez avec lui tant que les joueurs suivants fournissent probablement encore la couleur.`, 20);
  },
};

/** TKR-15: without the Petit but with the top trumps and safe side suits, hunt the Petit. */
const TKR_15: Heuristic = {
  id: 'TKR-15', role: 'taker', phase: 'lead', confidence: 'sourced',
  score(ctx, card) {
    if (!isTrump(card) || !ctx.inf.oudlersOut.includes('T01') || out(ctx) === 0) return null;
    const masters = masterTrumps(ctx);
    if (!masters.includes(card) || masters.length < 3 || uncontrolledSuits(ctx).length > 0) return null;
    return reason(this, `Le Petit n'est pas tombé et vous tenez ${cardList(masters)} : chassez-le avec vos atouts maîtres, vos couleurs sont sûres.`, 15);
  },
};

/** TKR-18: during a chelem, the Excuse is kept for the last trick (it wins it) and the Petit goes at trick 17. */
const TKR_18: Heuristic = {
  id: 'TKR-18', role: 'taker', phase: 'endgame', confidence: 'sourced',
  score(ctx, card) {
    if (!chelemInProgress(ctx) || !ctx.info.hand.includes('EX')) return null;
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
    if (petitThreatened(ctx) || chelemInProgress(ctx) || !winsNow(ctx, card) || winRisk(ctx, card).kind !== 'sure') return null;
    return reason(this, `Il reste ${plural(out(ctx), 'atout')} dehors : prenez ce pli avec le Petit maintenant. Le Petit au bout ne rapporte que ${petitAuBout(ctx)} points, et s'il est pris la défense gagne la prime et l'oudler.`, 25);
  },
};

export const TAKER_HEURISTICS: Heuristic[] = [
  TKR_01, TKR_02, TKR_03, TKR_04, TKR_05, TKR_06, TKR_07, TKR_08, TKR_12, TKR_13, TKR_14, TKR_15, TKR_18, MIS_06,
];

