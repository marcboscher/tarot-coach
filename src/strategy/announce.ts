import { type CardId, type Suit, SUIT_NAMES, isTrump, rankOf, suitOf } from '../engine/cards';
import { POIGNEE, type PoigneeSize, availablePoignees } from '../engine/poignee';
import { type Contract, contractLabel } from '../engine/scoring';
import type { InfoSet } from '../knowledge/infoset';
import { bidAdvice } from './bidding';
import { frList, withArticle } from './fr';
import { SUITS } from './handEval';
import type { Reason } from './types';

// Poignée (KB TKR-16, MIS-14) and chelem (TKR-17, TKR-18) advice, before the first card.

const reason = (id: string, text: string, weight: number, confidence: Reason['confidence'] = 'sourced', rule?: Reason['rule']): Reason =>
  rule ? { id, text, rule, weight, confidence } : { id, text, weight, confidence };

/** Defenders show a poignée only from this many trumps (MIS-14). */
const DEFENSE_MIN_TRUMPS = 13;

/**
 * The cards to show: the lowest trumps, keeping the Petit hidden while other trumps suffice;
 * the Excuse only when every trump is shown. Descending, Excuse last.
 */
function poigneeCards(hand: readonly CardId[], size: PoigneeSize): { cards: CardId[]; reason: Reason | null } {
  const count = POIGNEE[size].trumps;
  const trumps = hand.filter(isTrump).sort((a, b) => rankOf(a) - rankOf(b));
  const others = trumps.filter((c) => c !== 'T01');
  const desc = (cs: CardId[]) => [...cs].sort((a, b) => rankOf(b) - rankOf(a));
  const hasPetit = trumps.length > others.length;
  if (others.length >= count) {
    const r = hasPetit
      ? reason('TKR-16', 'Montrez vos plus petits atouts mais gardez le Petit caché : inutile de dire à la défense où il est, elle le chasserait.', 0, 'own', 'regle.poignee')
      : null;
    return { cards: desc(others.slice(0, count)), reason: r };
  }
  if (trumps.length >= count) {
    const cards = desc([...others.slice(0, count - 1), 'T01']);
    return { cards, reason: reason('TKR-16', `Il faut montrer le Petit pour arriver à ${count} atouts : la défense saura qu'il est chez vous, protégez-le.`, 0, 'own', 'regle.poignee') };
  }
  return {
    cards: [...desc(trumps), 'EX'],
    reason: reason('TKR-16', `L'Excuse complète la poignée : c'est permis parce que vous montrez tous vos atouts${hasPetit ? ', Petit compris' : ''}.`, 0, 'sourced', 'regle.poignee'),
  };
}

/**
 * The taker's hand counted as for the bid (Scale A plus the bidding adjustments, KB §2), with the bids made before
 * his own as context. The disputed BID-02 policy is not a count of the hand and is left out, as in the bid advice.
 */
function contractCount(info: InfoSet, contract: Contract): { score: number; counted: number; threshold: number } {
  const mine = info.bids.findIndex((b) => b.seat === info.seat && b.bid === contract);
  const before = mine < 0 ? [] : info.bids.slice(0, mine);
  const row = bidAdvice({ ...info, bids: before, phase: 'bidding' }).options.find((o) => o.bid === contract)!;
  const counted = row.score + row.adjustments.filter((r) => r.id !== 'BID-02').reduce((sum, r) => sum + r.weight, 0);
  return { score: row.score, counted, threshold: row.threshold };
}

export function poigneeAdvice(info: InfoSet): { declare: boolean; size?: PoigneeSize; cards?: CardId[]; reasons: Reason[] } {
  const hand = info.hand;
  const nTrumps = hand.filter(isTrump).length;
  const sizes = availablePoignees(hand);
  if (sizes.length === 0) {
    const n = nTrumps + (hand.includes('EX') ? 1 : 0);
    return { declare: false, reasons: [reason('TKR-16', `Une poignée demande au moins 10 atouts (Excuse comprise) ; vous en avez ${n}.`, 0, 'sourced', 'regle.poignee')] };
  }
  const size = sizes[sizes.length - 1];
  const { trumps: count, bonus } = POIGNEE[size];
  const reasons: Reason[] = [];

  if (info.seat === info.taker && info.contract) {
    const { score, counted, threshold } = contractCount(info, info.contract);
    const label = contractLabel(info.contract);
    const shown = counted !== score ? `${score} points (${counted} après ajustements)` : `${score} points`;
    if (counted < threshold) {
      reasons.push(reason('MIS-14', `Votre main vaut ${shown} pour un seuil de ${threshold} : la ${label} est incertaine. La prime de ${bonus} points va au camp gagnant, et montrer vos ${count} atouts renseigne la défense : ne montrez pas.`, -1, 'sourced', 'regle.poignee'));
      return { declare: false, reasons };
    }
    reasons.push(reason('TKR-16', `Votre ${label} est solide (main à ${shown} pour un seuil de ${threshold}) : montrez une poignée ${size}, ${bonus} points de plus pour le camp gagnant, sans multiplicateur.`, 1, 'sourced', 'regle.poignee'));
  } else {
    if (nTrumps < DEFENSE_MIN_TRUMPS) {
      reasons.push(reason('MIS-14', `En défense, la prime de ${bonus} points va au camp gagnant, souvent le preneur, et montrer ${count} atouts lui dit où ils sont : gardez votre poignée cachée.`, -1, 'sourced', 'regle.poignee'));
      return { declare: false, reasons };
    }
    reasons.push(reason('MIS-14', `Avec ${nTrumps} atouts en défense, le preneur en a très peu : la défense a de bonnes chances de gagner et la prime de ${bonus} points ira chez vous.`, 1, 'own', 'regle.poignee'));
  }

  const { cards, reason: hide } = poigneeCards(hand, size);
  if (hide) reasons.push(hide);
  return { declare: true, size, cards, reasons };
}

/** Why the hand could lose a trick; empty when there is no possible loser (TKR-17). */
function chelemLosers(hand: readonly CardId[]): string[] {
  const losers: string[] = [];
  const trumps = hand.filter(isTrump).map(rankOf).sort((a, b) => b - a);
  const out = 21 - trumps.length;
  let run = 0;
  while (trumps[run] === 21 - run) run++;
  if (run < out) {
    const top = `T${String(21 - run).padStart(2, '0')}`;
    losers.push(`${withArticle(top)} est dehors et la défense a ${out} atouts : vos atouts ne sont pas tous maîtres`);
  }
  for (const s of SUITS) {
    const cards = hand.filter((c) => suitOf(c) === s).sort((a, b) => rankOf(b) - rankOf(a));
    const firstLoser = cards.find((c, i) => rankOf(c) !== 14 - i);
    if (firstLoser) losers.push(`${withArticle(firstLoser)} peut être pris (${SUIT_NAMES[s as Suit]} non maître)`);
  }
  return losers;
}

export function chelemAdvice(info: InfoSet): { announce: boolean; reasons: Reason[] } {
  if (info.seat !== info.taker) {
    return { announce: false, reasons: [reason('TKR-17', "Vous êtes en défense : le chelem est l'affaire du preneur.", 0, 'sourced', 'regle.chelem')] };
  }
  const losers = chelemLosers(info.hand);
  if (losers.length > 0) {
    return {
      announce: false,
      reasons: [reason('TKR-17', `Pas de chelem : ${frList(losers)}. On annonce seulement une main sans aucune perdante, car un chelem annoncé et raté coûte 200 points.`, -1, 'sourced', 'regle.chelem')],
    };
  }
  const reasons = [
    reason('TKR-17', "Aucune perdante possible : atouts maîtres assez longs pour vider la défense, et chaque couleur coupée ou maîtresse. Annoncez le chelem (+400 points s'il est réussi) ; vous jouerez la première carte.", 1, 'sourced', 'regle.chelem'),
  ];
  if (info.hand.includes('EX')) {
    reasons.push(reason('TKR-18', "Gardez l'Excuse pour le dernier pli : pendant un chelem elle le gagne. Le Petit est alors au bout s'il est joué à l'avant-dernier pli.", 0, 'sourced', 'regle.chelem'));
  }
  return { announce: true, reasons };
}
