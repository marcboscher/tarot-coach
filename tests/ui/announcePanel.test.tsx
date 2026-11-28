// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type CardId, sortHand } from '../../src/engine/cards';
import { AnnouncePanel } from '../../src/ui/AnnouncePanel';

afterEach(cleanup);

const HAND: CardId[] = sortHand(['T21', 'T20', 'T15', 'T12', 'T10', 'T09', 'T08', 'T06', 'T04', 'T03', 'T02', 'S14', 'S05', 'H14', 'H03', 'D07', 'C14', 'C02']);

describe('AnnouncePanel (poignée)', () => {
  it('offers the default selection (lowest 10 trumps) and declares it', () => {
    const onPoignee = vi.fn();
    render(<AnnouncePanel kind="poignee" hand={HAND} onPoignee={onPoignee} onOpenRule={() => {}} showIndex="auto" />);
    expect(screen.getByLabelText("21 d'atout").getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByLabelText("2 d'atout").getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: /Annoncer la poignée/ }));
    expect(onPoignee).toHaveBeenCalledWith(['T20', 'T15', 'T12', 'T10', 'T09', 'T08', 'T06', 'T04', 'T03', 'T02']);
  });

  it('disables the announce button when the selection is edited to an invalid count', () => {
    render(<AnnouncePanel kind="poignee" hand={HAND} onPoignee={() => {}} onOpenRule={() => {}} showIndex="auto" />);
    fireEvent.click(screen.getByLabelText("2 d'atout"));
    expect((screen.getByRole('button', { name: /Annoncer la poignée/ }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText("21 d'atout"));
    expect((screen.getByRole('button', { name: /Annoncer la poignée/ }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('"Ne pas annoncer" declines', () => {
    const onPoignee = vi.fn();
    render(<AnnouncePanel kind="poignee" hand={HAND} onPoignee={onPoignee} onOpenRule={() => {}} showIndex="auto" />);
    fireEvent.click(screen.getByRole('button', { name: 'Ne pas annoncer' }));
    expect(onPoignee).toHaveBeenCalledWith(null);
  });
});
