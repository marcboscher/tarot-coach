// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newMatch } from '../../src/app/match';
import { DEFAULT_SETTINGS, SETTINGS_KEY } from '../../src/app/settings';
import { save } from '../../src/app/store';
import { App } from '../../src/ui/App';

beforeEach(() => {
  localStorage.clear();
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

  it('shows the bidding guide with 5 rows and their verdicts; a row opens its details', () => {
    render(<App />);
    const guide = screen.getByRole('region', { name: 'Guide des enchères' });
    const rows = within(guide).getAllByRole('button').filter((b) => b.getAttribute('aria-haspopup') === 'dialog');
    expect(rows).toHaveLength(5);
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringMatching(/^Passe/),
      expect.stringMatching(/^Petite×1/),
      expect.stringMatching(/^Garde×2/),
      expect.stringMatching(/^Garde Sans×4/),
      expect.stringMatching(/^Garde Contre×6/),
    ]);
    for (const r of rows) expect(r.textContent).toMatch(/(Recommandé|Limite|Déconseillé|Impossible)$/);
    fireEvent.click(rows[2]);
    const details = screen.getByRole('dialog', { name: /^Garde ×2 : / });
    expect(within(details).getByText(/Mise minimale : 25 × 2 = 50 points par adversaire/)).toBeTruthy();
    expect(within(details).getByText('Le chien est montré puis vous écartez 6 cartes.')).toBeTruthy();
    fireEvent.click(within(details).getByRole('button', { name: 'Fermer' }));
    expect(screen.queryByRole('dialog', { name: /^Garde ×2 : / })).toBeNull();
  });

  it('the bidGuide setting turns the guide off', () => {
    setSettings({ bidGuide: false });
    render(<App />);
    expect(screen.getByRole('button', { name: 'Passe' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Guide des enchères' })).toBeNull();
  });
});
