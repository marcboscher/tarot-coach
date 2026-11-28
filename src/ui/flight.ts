import type { CardId } from '../engine/cards';

/** Card motion (deal, play, chien): decoration only, never waited on by the game. */
export const FLY_MS = 260;

export const reducedMotion = (): boolean => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Where the human's last played card left the hand, so the trick can fly it in from there (FLIP). */
let launch: { card: CardId; rect: DOMRect; at: number } | null = null;
const LAUNCH_TTL_MS = 1000;

export function launchFrom(card: CardId, el: Element | null | undefined): void {
  launch = el ? { card, rect: el.getBoundingClientRect(), at: Date.now() } : null;
}

/** The launch rect for this card, once; null if it was another card or too long ago. */
export function takeLaunch(card: CardId): DOMRect | null {
  if (!launch || launch.card !== card) return null;
  const { rect, at } = launch;
  launch = null;
  return Date.now() - at < LAUNCH_TTL_MS ? rect : null;
}

/** Animate `el` from the `from` rect to where it now is (transform only). False when motion is off. */
export function flyFrom(el: HTMLElement, from: DOMRect): boolean {
  if (reducedMotion() || typeof el.animate !== 'function') return false;
  const to = el.getBoundingClientRect();
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  const scale = to.width ? from.width / to.width : 1;
  el.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${scale})` }, { transform: 'none' }], {
    duration: FLY_MS,
    easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)',
  });
  return true;
}
