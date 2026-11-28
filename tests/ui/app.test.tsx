// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newMatch } from '../../src/app/match';
import { load, save } from '../../src/app/store';
import { App } from '../../src/ui/App';

beforeEach(() => {
  localStorage.clear();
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
});
