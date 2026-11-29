/**
 * Type pairings under review, switchable with a temporary URL parameter: ?font=a|b|c (see theme.css).
 * a = Cormorant Garamond (the previous look), b = Playfair Display + EB Garamond (default), c = IM Fell English + Libre Baskerville.
 * Remove this file, the parameter and the unused @fontsource imports once a pairing is chosen.
 */
export const FONT_CHOICES = ['a', 'b', 'c'] as const;
export type FontChoice = (typeof FONT_CHOICES)[number];
export const DEFAULT_FONT: FontChoice = 'b';

export function fontChoice(search: string): FontChoice {
  const v = new URLSearchParams(search).get('font')?.toLowerCase();
  return (FONT_CHOICES as readonly string[]).includes(v ?? '') ? (v as FontChoice) : DEFAULT_FONT;
}

/** Marks the document with the chosen pairing (the default needs no mark, but carries it too for clarity). */
export function applyFontChoice(search: string = globalThis.location?.search ?? ''): FontChoice {
  const choice = fontChoice(search);
  document.documentElement.dataset.font = choice;
  return choice;
}
