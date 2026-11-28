import { type CardId, type Suit, isTrump, rankOf, suitOf } from './cards';
import type { RuleId } from '../rules/rulebook';

export type Played = { seat: number; card: CardId };
export type Forbidden = { rule: RuleId; message: string };

const SUIT_NAMES: Record<Suit, string> = { S: 'Pique', H: 'Cœur', D: 'Carreau', C: 'Trèfle' };

/** Suit of the first non-Excuse card of the trick; null if none yet. */
export function ledSuit(trick: Played[]): Suit | 'T' | null {
  const first = trick.find((p) => p.card !== 'EX');
  if (!first) return null;
  return suitOf(first.card) as Suit | 'T';
}

function highestTrump(trick: Played[]): number {
  return trick.reduce((m, p) => (isTrump(p.card) ? Math.max(m, rankOf(p.card)) : m), 0);
}

export function legalPlays(
  hand: CardId[],
  trick: Played[],
): { legal: CardId[]; forbidden: Record<CardId, Forbidden> } {
  const forbidden: Record<CardId, Forbidden> = {};
  const led = ledSuit(trick);
  const forbid = (c: CardId, rule: RuleId, message: string) => {
    forbidden[c] = { rule, message };
  };

  if (led !== null) {
    const trumps = hand.filter(isTrump);
    const top = highestTrump(trick);
    const higher = trumps.filter((c) => rankOf(c) > top);
    const monter = `Vous devez monter : vous avez un atout plus fort que le ${top}.`;

    if (led === 'T') {
      if (trumps.length > 0) {
        for (const c of hand) {
          if (c === 'EX') continue;
          if (!isTrump(c)) forbid(c, 'regle.fournir', "L'entame est atout : vous devez jouer atout.");
          else if (higher.length > 0 && rankOf(c) < top) forbid(c, 'regle.monter', monter);
        }
      }
    } else if (hand.some((c) => suitOf(c) === led)) {
      for (const c of hand) {
        if (c !== 'EX' && suitOf(c) !== led) {
          forbid(c, 'regle.fournir', `Vous devez fournir à ${SUIT_NAMES[led]}.`);
        }
      }
    } else if (trumps.length > 0) {
      for (const c of hand) {
        if (c === 'EX') continue;
        if (!isTrump(c)) {
          forbid(c, 'regle.couper', `Vous n'avez plus de ${SUIT_NAMES[led]} : vous devez couper avec un atout.`);
        } else if (higher.length > 0 && rankOf(c) < top) {
          forbid(c, 'regle.monter', monter);
        }
      }
    }
  }

  return { legal: hand.filter((c) => !(c in forbidden)), forbidden };
}
