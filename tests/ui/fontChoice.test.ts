// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_FONT, FONT_CHOICES, applyFontChoice, fontChoice } from '../../src/ui/fontChoice';

describe('type pairings under review', () => {
  it('?font=a|b|c picks a pairing; anything else gives the default', () => {
    expect(fontChoice('?font=a')).toBe('a');
    expect(fontChoice('?x=1&font=C')).toBe('c');
    expect(fontChoice('')).toBe(DEFAULT_FONT);
    expect(fontChoice('?font=zzz')).toBe(DEFAULT_FONT);
    expect(applyFontChoice('?font=c')).toBe('c');
    expect(document.documentElement.dataset.font).toBe('c');
    applyFontChoice('');
    expect(document.documentElement.dataset.font).toBe(DEFAULT_FONT);
  });

  it('every pairing is defined in the theme and bundled (no network font)', () => {
    const css = readFileSync('src/ui/theme.css', 'utf8');
    for (const c of FONT_CHOICES) expect(css).toContain(`:root[data-font='${c}']`);
    const main = readFileSync('src/main.tsx', 'utf8');
    for (const family of [...css.matchAll(/--font-(?:display|ui): '([^']+)'/g)].map((m) => m[1])) {
      expect(main).toContain(`@fontsource/${family.toLowerCase().replace(/ /g, '-')}/`);
    }
    expect(css + main).not.toMatch(/https?:\/\/fonts\./);
  });
});
