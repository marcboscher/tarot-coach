// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type CardId, cardName, sortHand } from '../../src/engine/cards';
import { EcartPanel } from '../../src/ui/EcartPanel';

afterEach(cleanup);

// 24 cards: 4 kings, the 3 bouts, 9 trumps, 8 low suit cards (exactly 8 discardable non-trumps).
const HAND24: CardId[] = sortHand([
  'S14', 'H14', 'D14', 'C14', 'T01', 'T21', 'EX',
  'T02', 'T03', 'T04', 'T05', 'T06', 'T07', 'T08', 'T09', 'T10',
  'S02', 'S03', 'H02', 'H03', 'D02', 'D03', 'C02', 'C03',
]);

const button = () => screen.getByRole('button', { name: "Valider l'écart" }) as HTMLButtonElement;
const tap = (c: CardId) => fireEvent.click(screen.getByLabelText(cardName(c)));

describe('EcartPanel', () => {
  it('enables "Valider l\'écart" only at exactly 6 valid cards', () => {
    const onEcart = vi.fn();
    render(<EcartPanel hand={HAND24} onEcart={onEcart} onOpenRule={() => {}} showIndex="auto" />);
    expect(button().disabled).toBe(true);

    for (const c of ['S02', 'S03', 'H02', 'H03', 'D02']) tap(c);
    expect(button().disabled).toBe(true);

    tap('D03');
    expect(button().disabled).toBe(false);

    tap('D03'); // toggles off
    expect(button().disabled).toBe(true);
    tap('D03');
    fireEvent.click(button());
    expect(onEcart).toHaveBeenCalledWith(expect.arrayContaining(['S02', 'S03', 'H02', 'H03', 'D02', 'D03']));
  });

  it('explains a forbidden card instead of selecting it', () => {
    render(<EcartPanel hand={HAND24} onEcart={() => {}} onOpenRule={() => {}} showIndex="auto" />);
    const king = screen.getByLabelText('Roi de Cœur');
    expect(king.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(king);
    expect(screen.getByText('On ne peut pas écarter un Roi.')).toBeTruthy();
    expect(king.getAttribute('aria-pressed')).toBe('false');
  });

  it('refuses trumps while plain cards remain, as a forbidden explanation', () => {
    render(<EcartPanel hand={HAND24} onEcart={() => {}} onOpenRule={() => {}} showIndex="auto" />);
    expect(screen.getByLabelText("5 d'atout").getAttribute('aria-disabled')).toBe('true');
  });
});
