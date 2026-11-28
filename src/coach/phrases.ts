import type { Contract } from '../engine/scoring';
import type { Verdict } from '../strategy/bidding';

// Fixed French copy of the bidding guide (design goal 9).

export const CHIEN_TEXT: Record<Contract, string> = {
  prise: 'Le chien est montré puis vous écartez 6 cartes.',
  garde: 'Le chien est montré puis vous écartez 6 cartes.',
  garde_sans: 'Le chien vous revient sans être vu.',
  garde_contre: 'Le chien va à la défense.',
};

/** "Mise minimale : 25 × 2 = 50 points par adversaire, Petit au bout : 10 × 2 = 20 points." */
export function stakeText(mult: number): string {
  return `Mise minimale : 25 × ${mult} = ${25 * mult} points par adversaire, Petit au bout : 10 × ${mult} = ${10 * mult} points.`;
}

export const VERDICT_LABEL: Record<Verdict, string> = {
  recommandé: 'Recommandé',
  limite: 'Limite',
  déconseillé: 'Déconseillé',
  impossible: 'Impossible',
};

/** BID-02 shown as a policy, never as points the hand holds. */
export const BID02_POLICY = 'Conseil : préférez la Garde quand vous êtes proche du seuil (règle discutée).';

export const PASSE_TEXT = 'Vous ne jouez pas ce coup-ci : vous défendez contre le preneur, ou la donne est redistribuée si tout le monde passe.';
