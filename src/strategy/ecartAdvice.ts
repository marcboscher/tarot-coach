import { type CardId, type Suit, isTrump, points, rankOf, sortHand, suitOf } from '../engine/cards';
import { ECART_SIZE, ecartRules } from '../engine/ecart';
import type { Contract } from '../engine/scoring';
import { capitalize, cardList as names } from './fr';
import { SUITS, SUIT_NAMES } from './handEval';
import type { Reason } from './types';

// Écart advice from the strategy KB §3.1 (ECA-01…ECA-13) and §7 MIS-03.

/** ECA-07: a Dame, Cavalier or Valet that is singleton or doubleton in a suit without its Roi. */
const isFragile = (c: CardId, suitLen: number, kingHeld: boolean) => !kingHeld && rankOf(c) >= 11 && suitLen <= 2;

/** Voids the trumps can afford: none below 7 (ECA-03/04), one at 7 or with the Petit to bring au bout (MIS-03, ECA-09), else two. */
function maxVoids(nTrumps: number, hasPetit: boolean): number {
  if (nTrumps < 7) return 0;
  return nTrumps >= 8 && !hasPetit ? 2 : 1;
}

export function suggestEcart(hand24: CardId[], contract: Contract): { cards: CardId[]; reasons: Reason[] } {
  if (contract === 'garde_sans' || contract === 'garde_contre') throw new Error(`Pas d'écart en ${contract}`);
  const reasons: Reason[] = [];
  const add = (id: string, text: string, weight: number, confidence: Reason['confidence'] = 'sourced', rule?: Reason['rule']) =>
    reasons.push(rule ? { id, text, rule, weight, confidence } : { id, text, weight, confidence });

  const nTrumps = hand24.filter(isTrump).length;
  const hasPetit = hand24.includes('T01');
  const { allowed, trumpsRequired } = ecartRules(hand24);
  const candidates = [...allowed].filter((c) => !isTrump(c));
  const suitCards = (s: Suit, from: readonly CardId[] = hand24) => from.filter((c) => suitOf(c) === s);
  const hasKing = (s: Suit) => hand24.includes(`${s}14`);
  const len = (s: Suit) => suitCards(s).length;

  // Forced: every non-trump candidate goes, plus the lowest non-oudler trumps (shown).
  if (trumpsRequired > 0) {
    const trumps = [...allowed].filter(isTrump).sort((a, b) => rankOf(a) - rankOf(b)).slice(0, trumpsRequired);
    const cards = sortHand([...candidates, ...trumps]);
    add('ECART', `Vous n'avez que ${candidates.length} carte${candidates.length > 1 ? 's' : ''} hors atouts, Rois et Excuse : il faut écarter ${trumpsRequired} atout${trumpsRequired > 1 ? 's' : ''}. Donnez les plus petits (${names(trumps)}), jamais un bout ; ils seront montrés à tous.`, 1, 'sourced', 'regle.ecart');
    if (candidates.length > 0) add('ECA-01', `Toutes vos autres cartes écartables partent : ${names(candidates)}.`, 1);
    return { cards, reasons };
  }

  const chosen: CardId[] = [];
  const voidsNow = () => SUITS.filter((s) => suitCards(s).every((c) => chosen.includes(c))).length;
  const limit = maxVoids(nTrumps, hasPetit);

  // ECA-02: void short dead suits first (no Roi, at most 4 cards; long suits are kept, ECA-05; a Dame-Cavalier
  // mariage is kept too, ECA-06).
  const mariage = (s: Suit) => !hasKing(s) && hand24.includes(`${s}13`) && hand24.includes(`${s}12`);
  const voidable = SUITS.filter((s) => !hasKing(s) && !mariage(s) && len(s) >= 1 && len(s) <= 4)
    .sort((a, b) => len(a) - len(b) || suitCards(a).reduce((t, c) => t + points(c), 0) - suitCards(b).reduce((t, c) => t + points(c), 0));
  const voided: Suit[] = [];
  for (const s of voidable) {
    if (voidsNow() >= limit) break;
    if (chosen.length + len(s) > ECART_SIZE) continue;
    chosen.push(...suitCards(s));
    voided.push(s);
  }
  for (const s of voided) {
    add('ECA-02', `Coupe à ${SUIT_NAMES[s]} : vous écartez ${names(suitCards(s))}. Avec ${nTrumps} atouts, vous pourrez couper à ${SUIT_NAMES[s]} et prendre les points que la défense y jouera.`, 1);
  }
  // Fill: the least useful cards first.
  const keep = (c: CardId): number => {
    const s = suitOf(c) as Suit;
    const r = rankOf(c);
    if (hasKing(s)) return (r === 13 ? 600 : r >= 11 ? 500 : 400) + r; // King guards and K-Q-x (ECA-10).
    if (len(s) >= 6) return 380 + r; // A 6+ card long suit is kept whole, before a mariage (ECA-05).
    if (len(s) >= 5) return 300 + r; // Long suit.
    if (r >= 11) {
      if (mariage(s) && r >= 12) return 350 + r; // Small mariage, kept before the long suit's small cards (ECA-06).
      return isFragile(c, len(s), false) ? -r : 150 + r; // Fragile honour: bank its points (ECA-07).
    }
    return 20 + 15 * len(s) + r; // Small cards, shortest suit first.
  };
  const rest = candidates.filter((c) => !chosen.includes(c)).sort((a, b) => keep(a) - keep(b) || rankOf(a) - rankOf(b));
  for (const strict of [true, false]) {
    for (const c of rest) {
      if (chosen.length === ECART_SIZE) break;
      if (chosen.includes(c)) continue;
      const s = suitOf(c) as Suit;
      const lastOfSuit = suitCards(s).filter((x) => !chosen.includes(x)).length === 1;
      if (strict && lastOfSuit && voidsNow() >= limit) continue;
      chosen.push(c);
    }
  }

  // Never keep a lone Dame or Cavalier whose guards went to the écart (ECA-07): bank the honour, keep a guard instead.
  for (let changed = true; changed; ) {
    changed = false;
    for (const s of SUITS) {
      if (hasKing(s)) continue;
      const kept = suitCards(s).filter((c) => !chosen.includes(c));
      if (kept.length !== 1 || rankOf(kept[0]) < 12) continue;
      const honour = kept[0];
      const guards = suitCards(s, chosen).filter((c) => rankOf(c) < rankOf(honour));
      if (guards.length === 0) continue;
      const small = guards.filter((c) => rankOf(c) < 11);
      const back = (small.length > 0 ? small : guards).sort((a, b) => rankOf(b) - rankOf(a))[0];
      chosen.splice(chosen.indexOf(back), 1, honour);
      changed = true;
    }
  }

  // Why no further void: only when one was still possible and the limit stopped it.
  const missedVoid = voidable.some((s) => !voided.includes(s) && len(s) + voided.reduce((t, v) => t + len(v), 0) <= ECART_SIZE);
  if (missedVoid && voidsNow() >= limit) {
    if (limit === 0) {
      add('ECA-03', `Avec ${nTrumps} atouts seulement, ne faites pas de coupe : chaque coupe vous raccourcit et la défense vous déborderait à l'atout.`, 0);
    } else if (limit === 2) {
      add('ECA-03', `Deux coupes, pas plus : avec ${nTrumps} atouts, une troisième vous ferait couper trop souvent et vous seriez débordé à l'atout.`, 0);
    } else if (hasPetit && nTrumps >= 8) {
      add('ECA-09', `Pour mener le Petit au bout, une seule coupe : il faut encore des atouts à la fin de la donne.`, 0);
    } else {
      add('MIS-03', `Une seule coupe avec ${nTrumps} atouts : deux coupes vous feraient déborder à l'atout, et la défense ferait tomber votre longue.`, 0);
    }
  }

  // Explanations of the fill and of what is kept.
  const honours = chosen.filter((c) => rankOf(c) >= 11);
  const inVoid = honours.filter((c) => voided.includes(suitOf(c) as Suit));
  const fragile = honours.filter((c) => !inVoid.includes(c) && isFragile(c, len(suitOf(c) as Suit), hasKing(suitOf(c) as Suit)));
  const other = honours.filter((c) => !inVoid.includes(c) && !fragile.includes(c));
  if (inVoid.length > 0) {
    add('ECA-07', `En coupant la couleur, vous mettez ${names(inVoid)} à l'abri : ${inVoid.length > 1 ? 'leurs' : 'ses'} points sont à vous pour sûr.`, 1, 'sourced', 'regle.points');
  }
  if (fragile.length > 0) {
    const one = fragile.length === 1;
    add('ECA-07', `${capitalize(names(fragile))} : ${one ? 'trop peu gardé, cet honneur serait pris' : 'trop peu gardés, ces honneurs seraient pris'} par un honneur adverse ; à l'écart, ${one ? 'ses' : 'leurs'} points sont à vous pour sûr.`, 1, 'sourced', 'regle.points');
  }
  if (other.length > 0) {
    add('ECA-07', `${capitalize(names(other))} : à l'écart, ${other.length > 1 ? 'leurs' : 'ses'} points sont à vous pour sûr plutôt qu'en jeu, où un honneur adverse peut les prendre.`, 1, 'sourced', 'regle.points');
  }
  for (const s of SUITS) {
    if (voided.includes(s)) continue;
    const small = suitCards(s, chosen).filter((c) => rankOf(c) < 11);
    if (small.length === 0) continue;
    const left = suitCards(s).filter((c) => !chosen.includes(c)).length;
    if (left === 0) add('ECA-02', `Vous écartez ${names(small)} : vous voilà coupé à ${SUIT_NAMES[s]}.`, 1);
    else if (left <= 2) add('ECA-13', `Vous écartez ${names(small)} : votre ${SUIT_NAMES[s]} devient court, jouez-le tôt pour vous en débarrasser et préparer une coupe.`, 1);
    else add('ECA-01', `Vous écartez ${names(small)} : ${small.length === 1 ? 'une petite carte' : 'des petites cartes'} à ${SUIT_NAMES[s]} qui ne ${small.length === 1 ? 'ferait' : 'feraient'} pas de pli.`, 1);
  }
  for (const s of SUITS) {
    const dame = `${s}13`;
    if (hasKing(s) && hand24.includes(dame) && !chosen.includes(dame)) {
      add('ECA-10', `Vous gardez la Dame de ${SUIT_NAMES[s]} avec son Roi : Roi-Dame fait deux plis, surtout si la défense ouvre la couleur.`, 0);
    } else if (hasKing(s) && len(s) >= 2 && suitCards(s).every((c) => c === `${s}14` || !chosen.includes(c)) && len(s) <= 3) {
      add('ECA-10', `Vous gardez le Roi de ${SUIT_NAMES[s]} avec sa garde : il fera son pli au premier tour.`, 0);
    }
    if (len(s) >= 5 && suitCards(s, chosen).length === 0) {
      add('ECA-05', `Vous gardez vos ${len(s)} cartes à ${SUIT_NAMES[s]} : cette longue fera tomber les atouts adverses.`, 0);
    }
    if (mariage(s) && !chosen.includes(`${s}13`) && !chosen.includes(`${s}12`)) {
      add('ECA-06', `Vous gardez Dame et Cavalier de ${SUIT_NAMES[s]} : une fois le Roi tombé, ce sont deux plis.`, 0);
    }
  }
  return { cards: sortHand(chosen), reasons };
}

