// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Badge, CrownIcon } from '../../src/ui/Badge';
import { TIP_LINGER_MS } from '../../src/ui/IconButton';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Badge', () => {
  it('is focusable, named, described, and its tooltip follows it (for :focus-visible + .tip)', () => {
    render(
      <Badge class="plate__dealer" label="Donneur" hint="A distribué cette donne.">
        D
      </Badge>,
    );
    const badge = screen.getByRole('img', { name: 'Donneur' });
    expect(badge.getAttribute('tabindex')).toBe('0');
    expect(document.getElementById(badge.getAttribute('aria-describedby')!)!.textContent).toBe('A distribué cette donne.');
    const tip = screen.getByRole('tooltip');
    expect(badge.nextElementSibling).toBe(tip);
    expect(tip.className).toContain('tip--above-start');
  });

  it('a tap on touch shows the tooltip for a moment; the mouse relies on hover', () => {
    render(
      <Badge class="plate__crown" label="Preneur" hint="Joue seul." tip="below">
        <CrownIcon />
      </Badge>,
    );
    const tip = screen.getByRole('tooltip');
    expect(tip.className).toContain('tip--below');
    const host = tip.parentElement!;
    fireEvent.pointerDown(host, { pointerType: 'mouse' });
    expect(tip.className).not.toContain('tip--open');
    fireEvent.pointerDown(host, { pointerType: 'touch' });
    expect(tip.className).toContain('tip--open');
    act(() => {
      vi.advanceTimersByTime(TIP_LINGER_MS);
    });
    expect(tip.className).not.toContain('tip--open');
  });
});
