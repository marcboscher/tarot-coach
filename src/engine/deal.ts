import { ALL_CARDS, type CardId } from './cards';
import { shuffle } from './rng';

/**
 * Uniform shuffle then slice: statistically equivalent to FFT 3-by-3 dealing.
 * Hands are indexed by seat; `dealer` is accepted for API stability (it does not
 * change the distribution).
 */
export function deal(rng: () => number, _dealer: number): { hands: CardId[][]; chien: CardId[] } {
  const deck = shuffle(ALL_CARDS, rng);
  const hands = [0, 1, 2, 3].map((s) => deck.slice(s * 18, s * 18 + 18));
  return { hands, chien: deck.slice(72) };
}
