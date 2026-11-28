import { type GameState, apply, legalActions, newDeal } from '../../src/engine/game';

/** First seat bids `contract`, the others pass; then play first legal actions for `steps` actions after the chelem call. */
export function playDeal(contract: 'prise' | 'garde' | 'garde_sans', steps: number, seed = 1): GameState {
  let s = newDeal(seed, 3);
  while (s.phase === 'redeal') s = newDeal(++seed, 3);
  s = apply(s, { type: 'bid', seat: s.turn, bid: contract });
  while (s.phase === 'bidding') s = apply(s, { type: 'bid', seat: s.turn, bid: 'passe' });
  if (s.phase === 'ecart') s = apply(s, legalActions(s)[0]);
  s = apply(s, { type: 'chelem', seat: s.turn, announce: false });
  for (let i = 0; i < steps && s.phase === 'play'; i++) s = apply(s, legalActions(s)[0]);
  return s;
}
