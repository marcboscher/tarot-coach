import { type CardId, type Suit, isTrump, points, rankOf, suitOf } from '../../engine/cards';
import { trickWinner } from '../../engine/trick';
import { capitalize, cardList, withArticle } from '../fr';
import type { Heuristic, PlayCtx } from './index';
import {
  SUIT_NAMES, chelemInProgress, fmtPts, isMaster, isOpponent, masterTrumps, mayHoldTrumpAbove,
  oppTrumps, oppTrumpsText, opponents, plural, reason, seatLabel, sideLosers, winRisk, winsNow,
} from './util';

// Card-play heuristics for any role (KB §5 GEN-xx, §7 MIS-05), plus the taker's closing rule GEN-10.
//
// Weight scale (shared with taker.ts and defense.ts):
//   strong recommendation ±30..50 · normal ±10..25 · nudge ±3..8.
// A heuristic returns null for cards it has no opinion about.

/** "le preneur (votre voisin de droite)" from a defender, "votre voisin de droite" from the taker. */
function who(ctx: PlayCtx, seat: number): string {
  return ctx.role === 'defense' ? `le preneur (${seatLabel(ctx, seat)})` : seatLabel(ctx, seat);
}

/** Opponents who cannot trump any more (void in trumps, or no unseen trump they could hold). */
function cannotTrump(ctx: PlayCtx, seat: number): boolean {
  return !mayHoldTrumpAbove(ctx, seat, 0);
}

/** Higher cards of `card`'s suit already played: "après la chute du Roi de Pique". */
function fallenText(ctx: PlayCtx, card: CardId): string {
  const s = suitOf(card);
  const fallen = [...ctx.inf.played].filter((c) => suitOf(c) === s && rankOf(c) > rankOf(card));
  if (fallen.length === 0) return '';
  const list = cardList(fallen);
  return ` après la chute ${list.startsWith('le ') ? `du ${list.slice(3)}` : `de ${list}`}`;
}

/** GEN-01: hard void inferences — don't lead a point card an opponent has shown he can ruff. */
const GEN_01: Heuristic = {
  id: 'GEN-01', role: 'any', phase: 'lead', confidence: 'sourced',
  score(ctx, card) {
    if (card === 'EX' || isTrump(card) || points(card) < 1.5) return null;
    const suit = suitOf(card) as Suit;
    const ruffer = opponents(ctx).find((o) => ctx.inf.voids[o]?.has(suit) && mayHoldTrumpAbove(ctx, o, 0));
    if (ruffer === undefined) return null;
    return reason(this, `${capitalize(who(ctx, ruffer))} n'a plus de ${SUIT_NAMES[suit]} (il n'a pas fourni) et peut encore avoir de l'atout : il pourrait couper ${withArticle(card)} (${fmtPts(points(card))}).`, -points(card) * 4);
  },
};

/** GEN-02: trump count — a master card nobody can ruff is a sure trick. */
const GEN_02: Heuristic = {
  id: 'GEN-02', role: 'any', phase: 'lead', confidence: 'own',
  score(ctx, card) {
    if (card === 'EX' || isTrump(card) || !isMaster(ctx, card)) return null;
    if (!opponents(ctx).every((o) => cannotTrump(ctx, o))) return null;
    const noTrump = ctx.role === 'taker' ? "la défense n'a plus d'atout" : "le preneur n'a plus d'atout";
    return reason(this, `${capitalize(withArticle(card))} est la carte maîtresse à ${SUIT_NAMES[suitOf(card) as Suit]}${fallenText(ctx, card)}, et ${noTrump} : ce pli est sûr.`, 12);
  },
};

/** GEN-05 branch weights (the coach's move explanations recognise the branch by them). */
export const GEN05_LAST_WINS = 20;
export const GEN05_SURE_TRUMP = 10;

/** GEN-05: position in the trick — last player wins as cheaply as possible; a lost trick costs the least valuable card. */
const GEN_05: Heuristic = {
  id: 'GEN-05', role: 'any', phase: 'follow', confidence: 'own',
  score(ctx, card) {
    if (card === 'EX') return null;
    const wins = winsNow(ctx, card);
    if (ctx.partnerWinning) {
      // Only when a card that does not over-ruff is legal: the rules may force me over my partner.
      if (wins && isTrump(card) && ctx.seatPosition === 3 && ctx.legal.some((c) => c !== 'EX' && !winsNow(ctx, c))) {
        return reason(this, `Votre partenaire gagne déjà ce pli : ne gaspillez pas ${withArticle(card)} à le surcouper.`, -10);
      }
      return null; // Charging a partner's trick is defence play (DEF-47).
    }
    const contenders = ctx.legal.filter((c) => c !== 'EX');
    if (wins) {
      const winners = contenders.filter((c) => winsNow(ctx, c)).sort((a, b) => rankOf(a) - rankOf(b));
      if (ctx.seatPosition === 3) {
        if (winners[0] === card) {
          return reason(this, `Dernier à jouer : ${withArticle(card)} est la plus petite carte qui gagne le pli, inutile de mettre plus haut.`, GEN05_LAST_WINS);
        }
        return reason(this, `${capitalize(withArticle(card))} gagne aussi, mais ${withArticle(winners[0])} suffit : vous jouez en dernier.`, 5);
      }
      if (isTrump(card)) {
        const sure = winners.filter((c) => isTrump(c) && winRisk(ctx, c).kind === 'sure');
        if (sure[0] === card) {
          return reason(this, `${capitalize(withArticle(card))} est le plus petit atout qui gagne sans pouvoir être surcoupé par ceux qui jouent après vous.`, GEN05_SURE_TRUMP);
        }
      }
      return null;
    }
    const cur = ctx.trick.some((p) => p.card !== 'EX') ? trickWinner(ctx.trick) : null;
    if (cur === null || !isOpponent(ctx, cur)) return null;
    // The trick is going to an opponent: lose as little as possible.
    if (card === 'T01') {
      return reason(this, `Le Petit serait pris : ${who(ctx, cur)} gagne ce pli et vous perdriez un oudler (4,5 points).`, -35);
    }
    const losing = contenders.filter((c) => !winsNow(ctx, c));
    const cheapest = [...losing].sort((a, b) => points(a) - points(b) || Number(isTrump(a)) - Number(isTrump(b)) || rankOf(a) - rankOf(b))[0];
    if (card === cheapest) {
      return reason(this, `Vous ne gagnez pas ce pli : ${withArticle(card)} est la carte qui vous coûte le moins.`, 3);
    }
    if (isTrump(card)) {
      const w = -Math.round(rankOf(card) / 5);
      return w === 0 ? null : reason(this, `Vous perdez ce pli : gardez ${withArticle(card)} pour plus tard, jouez un plus petit atout.`, w);
    }
    const w = -(points(card) - 0.5) * 3;
    return w === 0 ? null : reason(this, `Vous ne gagnez pas ce pli : ${withArticle(card)} (${fmtPts(points(card))}) irait à l'adversaire.`, w);
  },
};

/** GEN-10: "fermer" — the taker's master trumps can draw every trump left and every side card is master. */
const GEN_10: Heuristic = {
  id: 'GEN-10', role: 'taker', phase: 'lead', confidence: 'own',
  score(ctx, card) {
    const t = oppTrumps(ctx);
    if (!isTrump(card) && card !== 'EX' && t.n === 0 && sideLosers(ctx).length === 0) {
      return reason(this, "La défense n'a plus d'atout et toutes vos cartes de couleur sont maîtresses : déroulez, chaque pli est à vous.", 10);
    }
    if (!isTrump(card)) return null;
    const masters = masterTrumps(ctx);
    if (t.n === 0 || !masters.includes(card) || masters.length < t.n || sideLosers(ctx).length > 0) return null;
    return reason(this, `Fermez : ${oppTrumpsText(t)} et vous avez ${plural(masters.length, 'atout')} ${masters.length > 1 ? 'maîtres' : 'maître'}. Tirez-les avec ${cardList(masters.slice(0, t.n))} ; ensuite toutes vos cartes sont maîtresses.`, 25);
  },
};

/** MIS-05: don't keep the Excuse to the end — played to the last trick it goes to that trick's winner. */
const MIS_05: Heuristic = {
  id: 'MIS-05', role: 'any', phase: 'endgame', confidence: 'sourced',
  score(ctx, card) {
    if (card !== 'EX') return null;
    if (ctx.role === 'taker' && chelemInProgress(ctx)) return null; // TKR-18
    const left = ctx.info.hand.length;
    if (left > 4 || left < 2) return null;
    // The real deadline is trick 17 (2 cards left); before that it is only a reminder.
    if (left === 2) {
      return reason(this, "Dernière occasion : jouez l'Excuse maintenant. Gardée pour le dernier pli, elle irait au camp qui gagne ce pli, souvent l'adversaire.", 40);
    }
    return reason(this, `Il ne reste que ${left} plis : pensez à placer l'Excuse sur un pli que vous ne gagnerez pas, avant le dernier.`, left === 3 ? 6 : 4);
  },
};

export const GENERAL_HEURISTICS: Heuristic[] = [GEN_01, GEN_02, GEN_05, GEN_10, MIS_05];
