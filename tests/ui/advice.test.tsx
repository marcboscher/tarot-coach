// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { humanAct, isHumanTurn, nextDeal, stepComputer } from '../../src/app/controller';
import { type Match, newMatch } from '../../src/app/match';
import { save } from '../../src/app/store';
import { advise } from '../../src/coach/coach';
import { cardName } from '../../src/engine/cards';
import { poigneePending } from '../../src/engine/game';
import { infoSet } from '../../src/knowledge/infoset';
import { decide } from '../../src/strategy/decide';
import { withArticle } from '../../src/strategy/fr';
import { App } from '../../src/ui/App';

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('tarot-coach/names-asked', '1'); // skip the first-launch « Les joueurs » dialog
  localStorage.setItem('tarot-coach/tour-done', '1'); // and the first-launch tour
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const conseil = () => screen.getByRole('button', { name: 'Conseil' }) as HTMLButtonElement;

/** A saved match where it is the human's turn to play a card, with a computer card already in the trick. */
function humanToPlay(): Match {
  let m = newMatch(4242, 3);
  for (let guard = 0; guard < 2000; guard++) {
    const s = m.current;
    if (s.phase === 'redeal' || s.phase === 'done') m = nextDeal(m);
    else if (!isHumanTurn(m)) m = stepComputer(m);
    else if (s.phase === 'play' && !poigneePending(s, 0) && s.tricks.length > 1 && s.tricks[s.tricks.length - 1].cards.length > 0) return m;
    else m = humanAct(m, decide(infoSet(s, 0)).action);
  }
  throw new Error('no suitable state');
}

describe('Conseil', () => {
  it('is enabled on the human bid and opens the advice; disabled while a computer is to act', () => {
    save(newMatch(12345, 3)); // dealer 3: you speak first
    render(<App />);
    expect(conseil().disabled).toBe(false);
    fireEvent.click(conseil());
    const panel = screen.getByRole('dialog', { name: 'Conseil' });
    expect(within(panel).getByText('Pourquoi')).toBeTruthy();
    fireEvent.click(within(panel).getByRole('button', { name: 'Fermer' }));
    expect(screen.queryByRole('dialog', { name: 'Conseil' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Passe' }));
    expect(conseil().disabled).toBe(true);
  });

  it('the table pauses while an explanation is open', () => {
    save(humanToPlay());
    render(<App />);
    fireEvent.click(document.querySelector('.hand--active .card--tappable:not(.card--dimmed)')!);
    const area = () => screen.getByLabelText('Pli en cours');
    fireEvent.click(within(area()).getAllByRole('button')[0]);
    expect(screen.getByRole('dialog', { name: 'Pourquoi cette carte' })).toBeTruthy();
    const shown = area().textContent + String(area().children.length);
    act(() => void vi.advanceTimersByTime(10000));
    expect(area().textContent + String(area().children.length)).toBe(shown);
  });

  it('at a card play: recommends a card, which glows in the hand (not as a selection)', () => {
    const m = humanToPlay();
    save(m);
    render(<App />);
    const rec = advise(infoSet(m.current, 0)).recommended;
    if (rec.type !== 'play') throw new Error('expected a card');
    fireEvent.click(conseil());
    const panel = screen.getByRole('dialog', { name: 'Conseil' });
    expect(within(panel).getByText(new RegExp(`Jouez ${withArticle(rec.card)}`))).toBeTruthy();
    expect(within(panel).getByText('Ce que le coach suit')).toBeTruthy();
    expect(within(panel).getByText(/^Atouts restants chez les autres/)).toBeTruthy();
    fireEvent.click(within(panel).getByRole('button', { name: 'Fermer' }));

    const glowing = [...document.querySelectorAll('.hand__slot--advised .card')];
    expect(glowing.map((c) => c.getAttribute('aria-label'))).toEqual([cardName(rec.card)]);
    expect(glowing[0].classList.contains('card--selected')).toBe(false);
  });

  it('tapping a computer card in the trick explains it', () => {
    const m = humanToPlay();
    save(m);
    render(<App />);
    const trick = m.current.tricks[m.current.tricks.length - 1];
    const played = trick.cards[0];
    const card = within(screen.getByLabelText('Pli en cours')).getByRole('button', { name: cardName(played.card) });
    fireEvent.click(card);
    const pop = screen.getByRole('dialog', { name: 'Pourquoi cette carte' });
    expect(pop.textContent).toMatch(new RegExp(`^${['Vous', 'Est', 'Nord', 'Ouest'][played.seat]}`));
    fireEvent.click(within(pop).getByRole('button', { name: 'Fermer' }));
    expect(screen.queryByRole('dialog', { name: 'Pourquoi cette carte' })).toBeNull();
  });
});
