import { type CardId, type Suit, isTrump, points, rankOf, suitOf } from '../engine/cards';
import type { GameState } from '../engine/game';
import { ledSuit } from '../engine/legality';
import { currentWinner } from '../engine/trick';
import { type InfoSet, infoSet } from '../knowledge/infoset';
import { withArticle } from '../strategy/fr';
import { SUIT_NAMES } from '../strategy/handEval';
import '../strategy/heuristics/all';
import { HEURISTICS, type PlayCtx, appliesTo, buildPlayCtx } from '../strategy/heuristics/index';
import { DEF47_CHARGE, DEF47_CHARGE_POIGNEE, DEF55_SLIPS, DEF55_WINS } from '../strategy/heuristics/defense';
import { GEN05_LAST_WINS, GEN05_SURE_TRUMP } from '../strategy/heuristics/general';
import { fmtPts } from '../strategy/heuristics/util';
import type { Reason } from '../strategy/types';
import { SEAT_NAMES } from '../engine/seats';

// "Why did Ouest play that?" — from public information only. The explained seat's hand is never read:
// the position is rebuilt as the human saw it, with a hand made of the played card alone, and the
// heuristics that depend only on the trick and on public facts are re-run on that card.

export interface MoveExplanation {
  text: string;
  /** The 1–2 sentences of `text` (a rule link when `rule` is set). Empty for a neutral line. */
  reasons: Reason[];
}

const MAX_REASONS = 2;
const LAST_TRICKS = 4; // the Excuse should be placed before the last trick: "late" means the last 4
const LAST_TRICK = 17; // index of the 18th trick

/** The position just before `seat` played in trick `trickIndex`, as `seat` would see it minus its hand. */
function publicInfo(s: GameState, trickIndex: number, seat: number, card: CardId): InfoSet {
  const pub = infoSet(s, 0); // only its public fields are used below
  const t = pub.tricks[trickIndex];
  const before = t.cards.slice(0, t.cards.findIndex((p) => p.seat === seat));
  // Poignées are shown with a seat's first card: in the first trick, only those of seats that had played.
  const shownBy = new Set(trickIndex === 0 ? [...before.map((p) => p.seat), seat] : [0, 1, 2, 3]);
  return {
    seat,
    dealer: pub.dealer,
    hand: [card],
    contract: pub.contract,
    taker: pub.taker,
    bids: pub.bids,
    chienSeen: pub.chienSeen,
    myEcart: [],
    shownEcartTrumps: pub.shownEcartTrumps,
    poignees: pub.poignees.filter((p) => shownBy.has(p.seat)),
    chelemAnnounced: pub.chelemAnnounced,
    poigneePending: false,
    tricks: [...pub.tricks.slice(0, trickIndex), { leader: t.leader, cards: before, winner: null }],
    phase: 'play',
  };
}

const say = (id: string, text: string, rule?: Reason['rule']): Reason => ({ id, text, weight: 1, confidence: 'own', ...(rule ? { rule } : {}) });

/** "Nord était sûr" / "vous étiez sûr". */
function wasSure(seat: number): string {
  return seat === 0 ? 'vous étiez sûr' : `${SEAT_NAMES[seat]} était sûr`;
}

/**
 * Public reasoning a heuristic supports, rephrased in the third person; null when it does not fit.
 * Branches are recognised by the heuristics' named weights. Exported for tests.
 */
export function fromHeuristic(r: Reason, ctx: PlayCtx, who: string, card: CardId): Reason | null {
  const w = currentWinner(ctx.trick);
  const suit = SUIT_NAMES[suitOf(card) as Suit];
  const opp = ctx.role === 'taker' ? 'la défense' : 'le preneur';
  switch (r.id) {
    case 'DEF-47':
      if (w === null || (r.weight !== DEF47_CHARGE && r.weight !== DEF47_CHARGE_POIGNEE)) return null;
      return say(r.id, `${who} a probablement chargé ${withArticle(card)} (${fmtPts(points(card))}) parce que ${wasSure(w)} de remporter le pli.`);
    case 'DEF-55':
      if (r.weight === DEF55_WINS) return say(r.id, `${who} a probablement joué le Petit maintenant parce que le preneur ne pouvait plus surcouper : le Petit est sauvé.`, 'regle.petit-au-bout');
      if (r.weight === DEF55_SLIPS && w !== null) {
        return say(r.id, `${who} a probablement glissé le Petit sous l'atout de ${w === 0 ? 'vous' : SEAT_NAMES[w]}, sûr de gagner : le Petit est sauvé pour la défense.`);
      }
      return null;
    case 'TKR-14':
      return say(r.id, `${who} a probablement coupé avec le Petit parce qu'aucun adversaire après lui ne pouvait surcouper : l'oudler est sauvé.`);
    case 'DEF-23':
      return say(r.id, `${who} joue probablement dans la coupe du preneur : il n'a plus de ${suit} et devrait couper s'il lui reste de l'atout, ce qui raccourcit ses atouts.`);
    case 'DEF-05':
      return say(r.id, `${who} rejoue probablement ${suit}, la couleur qu'un partenaire a ouverte avec le Roi.`);
    case 'GEN-02':
      return say(r.id, `${who} joue ${withArticle(card)}, maître à ${suit}, quand ${opp} n'a plus d'atout : un pli sûr.`);
    case 'GEN-05':
      if (r.weight === GEN05_LAST_WINS) return say(r.id, `${who} joue en dernier et prend le pli avec ${withArticle(card)}.`);
      if (r.weight === GEN05_SURE_TRUMP) return say(r.id, `${who} prend probablement avec ${withArticle(card)} parce qu'aucun adversaire après lui ne peut surcouper.`);
      return null;
    case 'DEF-70':
      return say(r.id, `${who} place probablement l'Excuse sur un pli que le preneur est en train de gagner : elle ne lui coûte rien.`, 'regle.excuse');
    default:
      return null;
  }
}

/**
 * What the card says for sure (rules of following), or a likely intention not covered by a heuristic.
 * `explained`: a heuristic already gave the intention (then the generic Excuse line is dropped).
 */
function facts(ctx: PlayCtx, who: string, card: CardId, trickIndex: number, explained: boolean): Reason[] {
  const out: Reason[] = [];
  const led = ledSuit(ctx.trick);
  const taker = ctx.info.taker;
  if (card === 'EX') {
    if (trickIndex === LAST_TRICK) out.push(say('FAIT', `${who} n'avait plus que l'Excuse : jouée au dernier pli, elle va au camp qui gagne ce pli, sauf pendant un chelem.`, 'regle.excuse'));
    else if (trickIndex >= LAST_TRICK + 1 - LAST_TRICKS) out.push(say('MIS-05', `${who} place probablement l'Excuse avant le dernier pli : gardée jusqu'au bout, elle irait au camp qui gagne ce pli.`, 'regle.excuse'));
    else if (!explained) out.push(say('FAIT', `${who} joue l'Excuse : elle lui évite de fournir et reste dans son camp.`, 'regle.excuse'));
    return out;
  }
  if (led === null) {
    if (isTrump(card) && ctx.info.seat === taker) out.push(say('TKR-01', `${who} tire atout avec ${withArticle(card)}, probablement pour faire tomber les atouts de la défense.`));
    else if (!isTrump(card) && rankOf(card) === 14 && ctx.info.seat !== taker) {
      out.push(say('DEF-11', `${who} entame ${withArticle(card)} : il fait probablement son pli avant que le preneur ne puisse couper.`));
    }
    return out;
  }
  const suit = suitOf(card);
  if (suit !== led) {
    if (isTrump(card)) out.push(say('FAIT', `${who} n'a plus de ${SUIT_NAMES[led as Suit]} : il coupe avec ${withArticle(card)}.`, 'regle.couper'));
    else if (led === 'T') out.push(say('FAIT', `${who} n'a plus d'atout : il se défausse ${deCard(card)}.`, 'regle.defausse'));
    else out.push(say('FAIT', `${who} n'a plus ni ${SUIT_NAMES[led as Suit]} ni atout : il se défausse ${deCard(card)}.`, 'regle.defausse'));
  }
  if (isTrump(card)) {
    const top = Math.max(0, ...ctx.trick.filter((p) => isTrump(p.card)).map((p) => rankOf(p.card)));
    if (rankOf(card) < top) out.push(say('FAIT', `${who} n'a pas d'atout plus fort que le ${top} : on doit monter quand on le peut.`, 'regle.monter'));
  }
  return out;
}

/** "du 7 de Pique", "de la Dame de Cœur", "de l'As de Trèfle". */
function deCard(c: CardId): string {
  const a = withArticle(c);
  return a.startsWith('le ') ? `du ${a.slice(3)}` : `de ${a}`;
}

function neutral(ctx: PlayCtx, who: string, card: CardId): string {
  const led = ledSuit(ctx.trick);
  if (led === null) return `${who} entame avec ${withArticle(card)}.`;
  if (led === 'T') return `${who} fournit atout avec ${withArticle(card)}.`;
  return `${who} fournit à ${SUIT_NAMES[led as Suit]} avec ${withArticle(card)}.`;
}

/**
 * Why `seat` played its card in trick `trickIndex`, phrased from public information only
 * ("probablement" for intentions, plain facts for what the rules imply). Never reads that seat's hand.
 */
export function explainMove(s: GameState, trickIndex: number, seat: number): MoveExplanation {
  const played = s.tricks[trickIndex]?.cards.find((p) => p.seat === seat);
  if (!played) throw new Error(`explainMove: ${seat} n'a pas joué au pli ${trickIndex}`);
  const card = played.card;
  if (seat === 0) return { text: `Vous avez joué ${withArticle(card)}.`, reasons: [] };
  const who = SEAT_NAMES[seat];
  const ctx = buildPlayCtx(publicInfo(s, trickIndex, seat, card));

  const likely: Reason[] = [];
  for (const h of HEURISTICS) {
    if (!appliesTo(h, ctx)) continue;
    const r = h.score(ctx, card);
    if (!r || r.weight <= 0) continue;
    const said = fromHeuristic(r, ctx, who, card);
    if (said) likely.push(said);
  }
  // At most one likely intention (the first registered) and one fact: 1–2 sentences.
  const fact = facts(ctx, who, card, trickIndex, likely.length > 0)[0];
  const reasons = [...likely.slice(0, 1), ...(fact ? [fact] : [])].slice(0, MAX_REASONS);
  if (reasons.length === 0) return { text: neutral(ctx, who, card), reasons: [] };
  return { text: reasons.map((r) => r.text).join(' '), reasons };
}
