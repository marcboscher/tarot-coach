import { type CardId, isTrump, rankOf } from './cards';

export type PoigneeSize = 'simple' | 'double' | 'triple';

export const POIGNEE: Record<PoigneeSize, { trumps: number; bonus: number }> = {
  simple: { trumps: 10, bonus: 20 },
  double: { trumps: 13, bonus: 30 },
  triple: { trumps: 15, bonus: 40 },
};

const SIZES: readonly PoigneeSize[] = ['simple', 'double', 'triple'];

/** Trumps in hand, plus the Excuse which may stand in for a missing trump. */
function countAvailable(hand: readonly CardId[]): number {
  return hand.filter((c) => isTrump(c) || c === 'EX').length;
}

export function availablePoignees(hand: readonly CardId[]): PoigneeSize[] {
  const n = countAvailable(hand);
  return SIZES.filter((s) => POIGNEE[s].trumps <= n);
}

export function validatePoignee(
  hand: readonly CardId[],
  shown: readonly CardId[],
): { ok: boolean; size?: PoigneeSize; error?: string } {
  const size = SIZES.find((s) => POIGNEE[s].trumps === shown.length);
  if (!size) return { ok: false, error: 'Une poignée se montre avec exactement 10, 13 ou 15 atouts.' };
  if (new Set(shown).size !== shown.length || shown.some((c) => !(isTrump(c) || c === 'EX') || !hand.includes(c))) {
    return { ok: false, error: 'Carte invalide pour la poignée.' };
  }
  if (shown.includes('EX') && hand.some((c) => isTrump(c) && !shown.includes(c))) {
    return { ok: false, error: "Vous ne pouvez montrer l'Excuse que si vous montrez tous vos atouts." };
  }
  return { ok: true, size };
}

/** Lowest trumps first; Excuse only if the trumps alone cannot reach the count. Descending, Excuse last. */
export function defaultPoigneeSelection(hand: readonly CardId[], size: PoigneeSize): CardId[] {
  if (!availablePoignees(hand).includes(size)) throw new Error(`Poignée ${size} indisponible`);
  const count = POIGNEE[size].trumps;
  const trumps = hand.filter(isTrump).sort((a, b) => rankOf(a) - rankOf(b));
  const picked = trumps.slice(0, count).sort((a, b) => rankOf(b) - rankOf(a));
  return picked.length < count ? [...picked, 'EX'] : picked;
}
