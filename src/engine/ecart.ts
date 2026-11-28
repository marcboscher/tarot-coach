import { type CardId, isKing, isOudler, isTrump } from './cards';
import type { Forbidden } from './legality';

export const ECART_SIZE = 6;

const MSG_KING = 'On ne peut pas écarter un Roi.';
const MSG_OUDLER = 'On ne peut pas écarter un bout (Petit, 21, Excuse).';
const MSG_TRUMP = "Vous ne pouvez écarter un atout que si vous n'avez pas assez d'autres cartes.";
const MSG_FIRST = 'Vous devez écarter d\'abord toutes vos cartes hors atouts et Rois.';

/** Which cards of the 24-card hand (hand + chien) may go to the écart. */
export function ecartRules(hand24: CardId[]): {
  allowed: Set<CardId>;
  forbidden: Record<CardId, Forbidden>;
  trumpsRequired: number;
} {
  const n = hand24.filter((c) => !isKing(c) && !isTrump(c) && c !== 'EX').length;
  const trumpsOk = n < ECART_SIZE;
  const allowed = new Set<CardId>();
  const forbidden: Record<CardId, Forbidden> = {};
  for (const c of hand24) {
    let message: string | null = null;
    if (isKing(c)) message = MSG_KING;
    else if (isOudler(c)) message = MSG_OUDLER;
    else if (isTrump(c) && !trumpsOk) message = MSG_TRUMP;
    if (message) forbidden[c] = { rule: 'regle.ecart', message };
    else allowed.add(c);
  }
  return { allowed, forbidden, trumpsRequired: trumpsOk ? ECART_SIZE - n : 0 };
}

export function validateEcart(
  hand24: CardId[],
  chosen: CardId[],
): { ok: boolean; error?: string; shownTrumps: CardId[] } {
  const fail = (error: string) => ({ ok: false, error, shownTrumps: [] as CardId[] });
  if (chosen.length !== ECART_SIZE) return fail('Choisissez exactement 6 cartes.');
  const inHand = new Set(hand24);
  if (new Set(chosen).size !== chosen.length || chosen.some((c) => !inHand.has(c))) {
    return fail("Carte invalide pour l'écart.");
  }
  const { forbidden, trumpsRequired } = ecartRules(hand24);
  for (const c of chosen) if (forbidden[c]) return fail(forbidden[c].message);
  const shownTrumps = chosen.filter(isTrump).sort().reverse();
  if (shownTrumps.length > trumpsRequired) return fail(MSG_FIRST);
  return { ok: true, shownTrumps };
}
