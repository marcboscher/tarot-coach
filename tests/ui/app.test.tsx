// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { humanAct, isHumanTurn, nextDeal, stepComputer } from '../../src/app/controller';
import { type Match, newMatch } from '../../src/app/match';
import { load, save } from '../../src/app/store';
import { App } from '../../src/ui/App';
import { legalActions } from '../../src/engine/game';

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

const button = (name: string | RegExp) => screen.queryByRole('button', { name }) as HTMLButtonElement | null;

let log: string[] = [];

/** One human move through the UI, if one is expected (bids Garde when it may). Returns true when it acted. */
function humanMove(): boolean {
  const cont = button('Continuer');
  if (cont) return log.push('collect'), fireEvent.click(cont), true;
  const pass = button('Passe');
  if (pass && !pass.disabled) {
    const garde = button('Garde (×2)');
    fireEvent.click(garde && !garde.disabled ? garde : pass);
    return true;
  }
  const ecart = button("Valider l'écart");
  if (ecart) {
    const free = [...document.querySelectorAll('.card--tappable:not(.card--dimmed)')];
    for (const c of free) {
      if (!button("Valider l'écart")!.disabled) break;
      fireEvent.click(c);
    }
    fireEvent.click(button("Valider l'écart")!);
    log.push('ecart');
    return true;
  }
  const noChelem = button('Pas de chelem');
  if (noChelem) return fireEvent.click(noChelem), true;
  const noPoignee = button('Ne pas annoncer');
  if (noPoignee) return log.push('poignee'), fireEvent.click(noPoignee), true;
  const card = document.querySelector('.hand--active .card--tappable:not(.card--dimmed)');
  if (card) return log.push('card'), fireEvent.click(card), true;
  return false;
}

describe('App', () => {
  it('plays a whole deal as taker through the UI and saves every step', async () => {
    log = [];
    save(newMatch(12345, 3)); // dealer 3: you speak first

    render(<App />);
    for (let i = 0; i < 400 && !button('Donne suivante'); i++) {
      if (!humanMove()) await act(() => void vi.advanceTimersByTime(1000));
    }
    expect(button('Donne suivante')).toBeTruthy();
    expect(log.filter((x) => x === 'collect')).toHaveLength(18); // every trick waited for the player
    const done = load()!.current;
    expect(done.phase).toBe('done');
    expect(done.taker).toBe(0);
    expect(log.filter((x) => x === 'ecart')).toHaveLength(1);
    expect(log.filter((x) => x === 'card')).toHaveLength(18);
    expect(screen.getAllByText('Voir la règle').length).toBeGreaterThan(1);

    fireEvent.click(button('Donne suivante')!);
    expect(load()?.deals).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Donne suivante' })).toBeNull();
  });

  it('announces a cancelled deal, then redeals', async () => {
    let m = newMatch(1);
    m = { ...m, current: { ...m.current, phase: 'redeal', redealReason: 'all-pass' } };
    save(m);
    render(<App />);
    expect(screen.getByText('Tout le monde a passé : nouvelle donne.')).toBeTruthy();
    await act(() => void vi.advanceTimersByTime(2000));
    expect(screen.queryByText('Tout le monde a passé : nouvelle donne.')).toBeNull();
    expect(load()?.redeals).toBe(1);
  });

  it('opens the rulebook from the top bar and pauses the computer players', async () => {
    save(newMatch(7, 3)); // dealer 3: you speak first
    render(<App />);
    fireEvent.click(button('Passe')!);
    const before = load()!.current.bids.length;
    fireEvent.click(button('Règles')!);
    expect(screen.getByRole('dialog', { name: 'Règles du Tarot' })).toBeTruthy();
    await act(() => void vi.advanceTimersByTime(5000));
    expect(load()!.current.bids.length).toBe(before);
    fireEvent.click(button('Retour à la table')!);
    await act(() => void vi.advanceTimersByTime(1000));
    expect(load()!.current.bids.length).toBe(before + 1);
  });

  it('a computer Prise/Garde shows the chien until "Continuer", then a Chien badge stays on its plate', async () => {
    const start = computerTakesWithChien();
    save(start);
    render(<App />);
    for (let i = 0; i < 20 && load()!.current.phase === 'bidding'; i++) {
      if (button('Passe') && !button('Passe')!.disabled) fireEvent.click(button('Passe')!);
      else await act(() => void vi.advanceTimersByTime(1000));
    }
    const s = load()!.current;
    expect(s.phase).toBe('ecart');
    expect(screen.getByText(/prend \((Petite|Garde)\) : voici le chien\./)).toBeTruthy();

    await act(() => void vi.advanceTimersByTime(60_000));
    expect(load()!.current.phase).toBe('ecart'); // no écart until acknowledged
    expect(document.querySelectorAll('.chien .card')).toHaveLength(6);

    fireEvent.click(button('Continuer')!);
    // The chien stays until the taker's écart, and the button's room with it (hidden), so the cards do not slide down.
    expect(button('Continuer')).toBeNull();
    expect(document.querySelector('.center__continue-room[aria-hidden="true"] .center__continue')).toBeTruthy();
    expect(document.querySelectorAll('.chien .card')).toHaveLength(6);
    await act(() => void vi.advanceTimersByTime(1000));
    expect(load()!.current.phase).not.toBe('ecart');
    // The chien gone, the room stays (as for the trick) but leaves the chien's in-flow placement.
    expect(document.querySelector('.center__continue-room .center__continue')).toBeTruthy();
    expect(document.querySelector('.center__continue-room .center__continue--flow')).toBeNull();
    for (let i = 0; i < 40 && load()!.current.phase !== 'play'; i++) await act(() => void vi.advanceTimersByTime(1000));
    expect(load()!.current.phase).toBe('play');
    fireEvent.click(button('Chien')!);
    const popover = screen.getByRole('dialog', { name: 'Le chien' });
    expect([...popover.querySelectorAll('.card')].map((c) => c.getAttribute('aria-label'))).toHaveLength(6);
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));

    // Undo (back before your bid), pass again: the chien is shown again and blocks again.
    fireEvent.click(button('Menu')!);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Annuler mon dernier coup' }));
    expect(load()!.current.phase).toBe('bidding');
    for (let i = 0; i < 20 && load()!.current.phase === 'bidding'; i++) {
      if (button('Passe') && !button('Passe')!.disabled) fireEvent.click(button('Passe')!);
      else await act(() => void vi.advanceTimersByTime(1000));
    }
    await act(() => void vi.advanceTimersByTime(10_000));
    expect(load()!.current.phase).toBe('ecart');
    expect(button('Continuer')).toBeTruthy();
    expect(screen.queryByText(/pour poursuivre/)).toBeNull(); // the arrow is enough
  });

  it('dialogs and the menu take focus and close on Escape', () => {
    save(newMatch(7, 3));
    render(<App />);
    fireEvent.click(button('Menu')!);
    expect(document.activeElement?.textContent).toBe('Feuille de score'); // first enabled item (nothing to undo yet)
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();

    fireEvent.click(button('Menu')!);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Paramètres' }));
    const dialog = screen.getByRole('dialog', { name: 'Paramètres' });
    expect(document.activeElement).toBe(dialog);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Paramètres' })).toBeNull();
  });

  for (const bid of ['garde_sans', 'garde_contre'] as const) {
    it(`no Chien badge for ${bid}`, () => {
      let m = newMatch(5, 3); // dealer 3: you speak first
      m = humanAct(m, { type: 'bid', seat: 0, bid });
      for (let g = 0; g < 50 && m.current.phase !== 'play'; g++) {
        m = isHumanTurn(m) ? humanAct(m, firstHumanAction(m)) : stepComputer(m);
      }
      expect(m.current.phase).toBe('play');
      expect(['garde_sans', 'garde_contre']).toContain(m.current.contract);
      save(m);
      render(<App />);
      expect(document.querySelector('.plate--taker')).toBeTruthy();
      expect(button('Chien')).toBeNull();
    });
  }

  it('undo cancels the pending computer step', async () => {
    save(newMatch(7, 3)); // dealer 3: you speak first
    render(<App />);
    fireEvent.click(button('Passe')!); // a computer step is now scheduled
    await act(() => void vi.advanceTimersByTime(100));
    fireEvent.click(button('Menu')!);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Annuler mon dernier coup' }));
    expect(load()!.current.bids).toHaveLength(0);
    await act(() => void vi.advanceTimersByTime(5000));
    expect(load()!.current.bids).toHaveLength(0);
    expect(button('Passe')!.disabled).toBe(false);
  });

  it('a reload mid-trick resumes the same trick, then play goes on', async () => {
    let m = newMatch(99);
    for (let g = 0; g < 400; g++) {
      const s = m.current;
      if (s.phase === 'play' && s.tricks.length === 2 && s.tricks[1].cards.length === 2) break;
      m = s.phase === 'redeal' ? nextDeal(m) : isHumanTurn(m) ? humanAct(m, firstHumanAction(m)) : stepComputer(m);
    }
    const played = m.current.tricks[1].cards.map((p) => p.card);
    expect(played).toHaveLength(2);
    save(m);

    const trickCards = () => [...document.querySelectorAll('.trick .card')].map((c) => c.getAttribute('aria-label'));
    render(<App />);
    expect(trickCards()).toHaveLength(2);
    cleanup(); // "reload"
    render(<App />);
    expect(trickCards()).toHaveLength(2);
    for (let i = 0; i < 10 && trickCards().length === 2 && !document.querySelector('.hand--active'); i++) {
      await act(() => void vi.advanceTimersByTime(1000));
    }
    expect(trickCards().length > 2 || document.querySelector('.hand--active')).toBeTruthy();
  });
  it('setting « Après chaque pli »: "lent" and "rapide" collect the trick by themselves, "clic" waits', async () => {
    const heldAfter = async (afterTrick: string, waitMs: number) => {
      cleanup();
      localStorage.clear();
  localStorage.setItem('tarot-coach/names-asked', '1'); // skip the first-launch « Les joueurs » dialog
  localStorage.setItem('tarot-coach/tour-done', '1'); // and the first-launch tour
      localStorage.setItem('tarot-coach/settings', JSON.stringify({ afterTrick }));
      save(newMatch(12345, 3));
      render(<App />);
      const trickHeld = () => screen.queryByText(/^Pli pour /) !== null;
      for (let i = 0; i < 300 && !trickHeld(); i++) {
        if (button('Passe')) fireEvent.click(button('Passe')!);
        else if (!humanMove()) await act(() => void vi.advanceTimersByTime(200)); // humanMove also acknowledges the chien
      }
      expect(trickHeld()).toBe(true);
      await act(() => void vi.advanceTimersByTime(waitMs));
      await act(() => void vi.advanceTimersByTime(350)); // the sweep
      return trickHeld();
    };
    expect(await heldAfter('rapide', 950)).toBe(false);
    expect(await heldAfter('lent', 1500)).toBe(true); // still on the table after 1.5 s…
    expect(await heldAfter('lent', 2600)).toBe(false); // …collected after 2.5 s
    expect(await heldAfter('clic', 60_000)).toBe(true);
  });
});

/** Scripted human: passes, no chelem, no poignée, otherwise the first legal action. */
function firstHumanAction(m: Match) {
  const acts = legalActions(m.current);
  return acts.find((a) => a.type === 'bid' && a.bid === 'passe') ?? acts.find((a) => a.type === 'chelem' && !a.announce) ?? acts.find((a) => a.type === 'poignee' && a.cards === null) ?? acts[0];
}

/** A match (before bidding) where you pass and a computer takes Prise or Garde. */
function computerTakesWithChien(): Match {
  for (let seed = 1; seed < 500; seed++) {
    const start = newMatch(seed);
    let m = start;
    while (m.current.phase === 'bidding') m = isHumanTurn(m) ? humanAct(m, { type: 'bid', seat: 0, bid: 'passe' }) : stepComputer(m);
    if (m.current.phase === 'ecart' && m.current.taker !== 0) return start;
  }
  throw new Error('no seed found');
}

describe('App save failure', () => {
  it('shows a discreet "Sauvegarde impossible" toast when saving fails, without blocking play', async () => {
    save(newMatch(12345, 3));
    const real = globalThis.localStorage;
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => real.getItem(k),
      setItem: () => {
        throw new DOMException('quota', 'QuotaExceededError');
      },
      removeItem: (k: string) => real.removeItem(k),
    });
    try {
      render(<App />);
      expect(screen.getByRole('status').textContent).toContain('Sauvegarde impossible');
      expect(button('Passe')).toBeTruthy(); // play goes on
      await act(() => void vi.advanceTimersByTime(5000));
      expect(screen.queryByText('Sauvegarde impossible')).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('a completed trick stays until the player collects it (button or Space), then "Dernier pli" shows it', async () => {
    save(newMatch(12345, 3));
    render(<App />);
    // Play until the first trick is complete and held on the table.
    for (let i = 0; i < 200 && !button('Continuer'); i++) {
      if (!humanMove()) await act(() => void vi.advanceTimersByTime(1000));
      if (load()!.current.tricks.some((t) => t.winner !== null)) break;
    }
    // Some seat may still need to act before the hold shows: let the computers finish the trick.
    for (let i = 0; i < 10 && !button('Continuer'); i++) await act(() => void vi.advanceTimersByTime(1000));
    expect(button('Continuer')).toBeTruthy();
    const before = load()!.current.tricks.length;
    await act(() => void vi.advanceTimersByTime(60_000)); // nothing moves on by itself
    expect(button('Continuer')).toBeTruthy();
    expect(load()!.current.tricks.length).toBe(before);
    await act(() => void fireEvent.keyDown(window, { key: ' ' }));
    await act(() => void vi.advanceTimersByTime(400));
    expect(button('Continuer')).toBeNull();

    fireEvent.click(button('Dernier pli')!);
    const dialog = screen.getByRole('dialog', { name: 'Dernier pli' });
    expect(dialog.textContent).toMatch(/Pli 1 : remporté par/);
    expect(dialog.querySelectorAll('.lasttrick__item')).toHaveLength(4);
  });

  it('"Conseil" sits next to the hand and is enabled only on the player\'s decisions', async () => {
    save(newMatch(12345, 3)); // you speak first
    render(<App />);
    const conseil = button('Conseil')!;
    expect(conseil.closest('.tray')).toBeTruthy(); // in the player's own space, with the hand
    expect(document.querySelector('.tray .hand')).toBeTruthy();
    expect(conseil.disabled).toBe(false);
    fireEvent.click(button('Passe')!);
    expect(button('Conseil')!.disabled).toBe(true);
  });

});
