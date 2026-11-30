// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newMatch } from '../../src/app/match';
import { MATCH_KEY, load, save } from '../../src/app/store';
import { App } from '../../src/ui/App';
import { ErrorBoundary } from '../../src/ui/ErrorBoundary';

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('tarot-coach/names-asked', '1'); // skip the first-launch « Les joueurs » dialog
  localStorage.setItem('tarot-coach/tour-done', '1'); // and the first-launch tour
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** A save that passes load()'s shape checks but is broken deeper (no tricks, no bids). */
function corruptSave() {
  const m = newMatch(7, 0);
  const broken = { ...m, current: { ...m.current, bids: undefined, tricks: undefined, phase: 'play' } };
  localStorage.setItem(MATCH_KEY, JSON.stringify(broken));
  expect(load()).not.toBeNull(); // the shallow checks don't catch it
}

describe('ErrorBoundary', () => {
  it('a damaged save shows "Un problème est survenu" instead of a blank page', () => {
    corruptSave();
    render(
      <ErrorBoundary onRestart={() => {}}>
        <App />
      </ErrorBoundary>,
    );
    expect(screen.getByText('Un problème est survenu')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Nouvelle partie' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeTruthy();
  });

  it('"Nouvelle partie" forgets the damaged save and restarts; the next launch works', () => {
    corruptSave();
    const restart = vi.fn();
    render(
      <ErrorBoundary onRestart={restart}>
        <App />
      </ErrorBoundary>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Nouvelle partie' }));
    expect(localStorage.getItem(MATCH_KEY)).toBeNull();
    expect(restart).toHaveBeenCalledTimes(1);

    // What the reload does: a fresh launch on a clean slate draws the table.
    cleanup();
    render(
      <ErrorBoundary onRestart={() => {}}>
        <App />
      </ErrorBoundary>,
    );
    expect(screen.queryByText('Un problème est survenu')).toBeNull();
    expect(screen.getByRole('button', { name: 'Menu' })).toBeTruthy();
  });

  it('"Réessayer" restarts without deleting the save', () => {
    save(newMatch(3, 0));
    const restart = vi.fn();
    const Boom = () => {
      throw new Error('boom');
    };
    render(
      <ErrorBoundary onRestart={restart}>
        <Boom />
      </ErrorBoundary>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(restart).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(MATCH_KEY)).not.toBeNull();
  });
});
