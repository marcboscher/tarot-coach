// @vitest-environment happy-dom
import { readdirSync, readFileSync } from 'node:fs';
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { APP_VERSION } from '../../src/app/version';
import type { CardId } from '../../src/engine/cards';
import { About } from '../../src/ui/About';
import { launchFrom, takeLaunch } from '../../src/ui/flight';
import { Hand } from '../../src/ui/Hand';
import { TrickArea } from '../../src/ui/TrickArea';
import { SWEEP_MS } from '../../src/ui/useMatch';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  launchFrom('EX', null); // drop any launch a test left behind
});

const HAND: CardId[] = ['T05', 'H09', 'H03', 'S02', 'D12'];
const dealing = () => document.querySelector('.hand')!.classList.contains('hand--dealing');

describe('À propos', () => {
  it('credits the cards and the rules, and shows the version', () => {
    render(<About onClose={() => {}} />);
    const text = document.body.textContent!;
    expect(text).toContain('B.-P. Grimaud (1898)');
    expect(text).toContain('ark:/12148/btv1b10510159t');
    expect(text).toContain('Wikimedia Commons');
    expect(text).toContain('Domaine public');
    expect(text).toContain('Fédération Française de Tarot');
    expect(APP_VERSION).toMatch(/^\d+\.\d+(\.\d+( \([0-9a-f]{7}\))?|-dev)$/);
    expect(text).toContain(`Version ${APP_VERSION}`);
  });
});

describe('deal animation', () => {
  it('fans the cards in once per deal, staggered, not again when the hand is shown anew', () => {
    const { unmount } = render(<Hand cards={HAND} dealId="d-1" onOpenRule={() => {}} showIndex="auto" />);
    expect(dealing()).toBe(true);
    const order = [...document.querySelectorAll<HTMLElement>('.hand__slot')].map((el) => el.style.getPropertyValue('--deal-i'));
    expect(order).toEqual(['0', '1', '2', '3', '4']);
    unmount();

    // Same deal, new panel (e.g. bidding → écart): no second deal.
    const again = render(<Hand cards={HAND} dealId="d-1" onOpenRule={() => {}} showIndex="auto" />);
    expect(dealing()).toBe(false);

    // Next deal, same hand component: dealt again.
    again.rerender(<Hand cards={HAND} dealId="d-2" onOpenRule={() => {}} showIndex="auto" />);
    expect(dealing()).toBe(true);
  });

  it('does not animate a hand that is not part of a deal (écart, poignée)', () => {
    render(<Hand cards={HAND} onOpenRule={() => {}} showIndex="auto" />);
    expect(dealing()).toBe(false);
  });
});

describe('card play from the hand (FLIP)', () => {
  it('remembers where a played card left the hand, for that card only, once', () => {
    const onPlay = vi.fn();
    render(<Hand cards={HAND} trick={[]} onPlay={onPlay} onOpenRule={() => {}} showIndex="auto" />);
    fireEvent.click(screen.getByLabelText('9 de Cœur'));
    expect(onPlay).toHaveBeenCalledWith('H09');
    expect(takeLaunch('H03')).toBeNull();
    expect(takeLaunch('H09')).not.toBeNull();
    expect(takeLaunch('H09')).toBeNull();
  });

  it('flies the human card from its hand slot into the trick with a transform', () => {
    const animate = vi.fn();
    (HTMLElement.prototype as unknown as { animate: unknown }).animate = animate;
    vi.spyOn(globalThis, 'matchMedia').mockReturnValue({ matches: false } as MediaQueryList);
    const from = document.createElement('div');
    vi.spyOn(from, 'getBoundingClientRect').mockReturnValue({ left: 100, top: 600, width: 96, height: 170 } as DOMRect);
    launchFrom('H09', from);

    const trick = render(<TrickArea cards={[{ seat: 0, card: 'H09' }]} winner={null} sweeping={false} showIndex="auto" />);
    expect(animate).toHaveBeenCalledTimes(1);
    const [frames, opts] = animate.mock.calls[0] as [Keyframe[], KeyframeAnimationOptions];
    expect(String(frames[0].transform)).toMatch(/^translate\(.+px, .+px\) scale\(.+\)$/);
    expect(frames[1].transform).toBe('none');
    expect(opts.duration).toBeLessThanOrEqual(300);
    // Its CSS slide-in is off, and stays off when the trick is won (re-render).
    expect(document.querySelector('.trick__slot--flown')).toBeTruthy();
    trick.rerender(<TrickArea cards={[{ seat: 0, card: 'H09' }]} winner={0} sweeping={false} showIndex="auto" />);
    expect(document.querySelector('.trick__slot--flown.trick__slot--winner')).toBeTruthy();
    expect(animate).toHaveBeenCalledTimes(1);
  });

  it('does not move the card when the user asks for reduced motion', () => {
    const animate = vi.fn();
    (HTMLElement.prototype as unknown as { animate: unknown }).animate = animate;
    vi.spyOn(globalThis, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
    launchFrom('H09', document.createElement('div'));
    render(<TrickArea cards={[{ seat: 0, card: 'H09' }]} winner={null} sweeping={false} showIndex="auto" />);
    expect(animate).not.toHaveBeenCalled();
  });
});

describe('motion budget', () => {
  const css = readdirSync('src/ui')
    .filter((f) => f.endsWith('.css'))
    .map((f) => readFileSync(`src/ui/${f}`, 'utf8'))
    .join('\n');

  it('keeps every animation and transition at 300 ms or less', () => {
    const durations = [...css.matchAll(/\b(\d*\.?\d+)(ms|s)\b/g)].map((m) => Number(m[1]) * (m[2] === 's' ? 1000 : 1));
    expect(durations.length).toBeGreaterThan(0);
    expect(Math.max(...durations)).toBeLessThanOrEqual(300);
    expect(SWEEP_MS).toBeLessThanOrEqual(300);
  });

  it('turns movement off under prefers-reduced-motion', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*\.trick--sweep-/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*\.hand--dealing/);
  });
});
