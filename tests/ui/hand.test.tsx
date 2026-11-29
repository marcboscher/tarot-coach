// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { useState } from 'preact/hooks';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CardId } from '../../src/engine/cards';
import type { Played } from '../../src/engine/legality';
import type { RuleId } from '../../src/rules/rulebook';
import { CLOSE_UP_MS, Hand, MIN_STRIP, handCardWidth, handLayout } from '../../src/ui/Hand';
import { Rulebook } from '../../src/ui/Rulebook';

afterEach(cleanup);

const HAND: CardId[] = ['T05', 'H09', 'H03', 'S02', 'D12'];
const TRICK: Played[] = [{ seat: 3, card: 'H10' }];

describe('Hand', () => {
  it('dims a forbidden card, explains it on tap, and plays a legal card', () => {
    const onPlay = vi.fn();
    render(<Hand cards={HAND} trick={TRICK} onPlay={onPlay} onOpenRule={() => {}} showIndex="auto" />);

    const s02 = screen.getByLabelText('2 de Pique');
    expect(s02.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(s02);
    expect(screen.getByText('Vous devez fournir à Cœur.')).toBeTruthy();
    expect(onPlay).not.toHaveBeenCalled();

    fireEvent.click(screen.getByLabelText('9 de Cœur'));
    expect(onPlay).toHaveBeenCalledWith('H09');
  });

  it('is not tappable when no play is expected', () => {
    render(<Hand cards={HAND} onOpenRule={() => {}} showIndex="auto" />);
    expect(screen.getByLabelText('2 de Pique').getAttribute('role')).toBeNull();
  });
});

describe('RulePopover → Rulebook', () => {
  function Harness() {
    const [rule, setRule] = useState<RuleId | null>(null);
    return rule ? (
      <Rulebook focus={rule} onClose={() => setRule(null)} />
    ) : (
      <Hand cards={HAND} trick={TRICK} onPlay={() => {}} onOpenRule={setRule} showIndex="auto" />
    );
  }

  it('"Voir la règle" opens the rulebook on the cited section', () => {
    render(<Harness />);
    fireEvent.click(screen.getByLabelText('2 de Pique'));
    fireEvent.click(screen.getByText('Voir la règle'));
    const section = document.getElementById('regle.fournir');
    expect(section).toBeTruthy();
    expect(section!.classList.contains('rule--focus')).toBe(true);
    expect(document.querySelectorAll('.rule--focus')).toHaveLength(1);
    expect(section!.querySelector('h2')!.textContent).toBe('Fournir');
  });
});

describe('handLayout', () => {
  // Hand width ≈ viewport − room padding 16 − rail 28 − seat padding 16 − 8.
  const sizes: [number, number][] = [[768, 1024], [1024, 768], [820, 1180], [1180, 820], [1440, 900]];
  for (const [vw, vh] of sizes) {
    for (const n of [18, 24]) {
      it(`${n} cards at ${vw}×${vh}: every card keeps a ≥ ${MIN_STRIP} px strip and the rows fit`, () => {
        const w = handCardWidth(vw, vh);
        const width = vw - 68;
        const { rows, perRow, step } = handLayout(n, width, w);
        expect(step).toBeGreaterThanOrEqual(MIN_STRIP);
        expect(rows).toBeLessThanOrEqual(2);
        expect((perRow - 1) * step + w).toBeLessThanOrEqual(width);
      });
    }
  }
});

describe('Hand closing up', () => {
  it('when a card leaves the hand, the others glide to their new place; a new deal does not animate', () => {
    const animate = vi.fn();
    const orig = Element.prototype.animate;
    Element.prototype.animate = animate as unknown as typeof orig;
    try {
      const props = { onOpenRule: () => {}, showIndex: 'auto' as const };
      const { rerender } = render(<Hand cards={HAND} {...props} />);
      expect(animate).not.toHaveBeenCalled();

      rerender(<Hand cards={HAND.filter((c) => c !== 'H03')} {...props} />);
      expect(animate).toHaveBeenCalled();
      const [frames, opts] = animate.mock.calls[0];
      expect(frames[1]).toMatchObject({ translate: '0px 0px' });
      expect(opts.duration).toBe(CLOSE_UP_MS);

      animate.mockClear();
      rerender(<Hand cards={['T01', 'T02', 'T03', 'T04', 'T06']} {...props} />);
      expect(animate).not.toHaveBeenCalled();
    } finally {
      Element.prototype.animate = orig;
    }
  });

  it('closes up across a panel change too: the écart hand is replaced by the play hand', () => {
    const animate = vi.fn();
    const orig = Element.prototype.animate;
    Element.prototype.animate = animate as unknown as typeof orig;
    try {
      const props = { onOpenRule: () => {}, showIndex: 'auto' as const };
      render(<Hand cards={HAND} onToggle={() => {}} {...props} />);
      cleanup(); // the écart panel goes away with its hand
      render(<Hand cards={HAND.filter((c) => c !== 'H03' && c !== 'S02')} {...props} />);
      expect(animate).toHaveBeenCalled();
    } finally {
      Element.prototype.animate = orig;
    }
  });
});
