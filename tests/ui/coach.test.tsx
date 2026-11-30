// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newMatch } from '../../src/app/match';
import { DEFAULT_SETTINGS, SETTINGS_KEY } from '../../src/app/settings';
import { save } from '../../src/app/store';
import { App } from '../../src/ui/App';

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('tarot-coach/names-asked', '1'); // skip the first-launch « Les joueurs » dialog
  localStorage.setItem('tarot-coach/tour-done', '1'); // and the first-launch tour
  vi.useFakeTimers();
  save(newMatch(12345, 3)); // dealer 3: you speak first
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const setSettings = (patch: object) => localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...DEFAULT_SETTINGS, ...patch }));

describe('coach UI', () => {
  it('the "Plan de jeu" chip opens the hand plan', () => {
    render(<App />);
    expect(screen.queryByRole('dialog', { name: 'Plan de jeu' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Plan de jeu' }));
    const panel = screen.getByRole('dialog', { name: 'Plan de jeu' });
    expect(within(panel).getByText(/Force de la main : \d+ points/)).toBeTruthy();
    expect(within(panel).getByText(/^Si vous prenez/)).toBeTruthy();
    expect(within(panel).getByText(/^En défense/)).toBeTruthy();
    fireEvent.click(within(panel).getByRole('button', { name: 'Fermer' }));
    expect(screen.queryByRole('dialog', { name: 'Plan de jeu' })).toBeNull();
  });

  it('opens the plan by itself at deal start when coaching is automatic', () => {
    setSettings({ coachLevel: 'auto' });
    render(<App />);
    expect(screen.getByRole('dialog', { name: 'Plan de jeu' })).toBeTruthy();
  });

  it('no bidding guide panel: during the bid, « Conseil » gives the advised bid with its reasons', () => {
    render(<App />);
    expect(screen.getByRole('button', { name: 'Passe' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Guide des enchères' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Conseil' }));
    const panel = screen.getByRole('dialog', { name: 'Conseil' });
    expect(panel.textContent).toMatch(/Passe|Petite|Garde/);
    expect(panel.textContent).toMatch(/Pourquoi/i);
  });
});
