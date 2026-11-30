// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NAMES_ASKED_KEY, TOUR_DONE_KEY } from '../../src/app/settings';
import { App } from '../../src/ui/App';
import { TOUR_STEPS } from '../../src/ui/Tour';

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const tour = () => screen.queryByRole('dialog', { name: /Bienvenue|Le coach|Le plan de jeu|Votre jeu|Règles et menu/ });
const next = () => fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));

describe('guided tour', () => {
  it('first launch: comes after « Les joueurs », starts on the coach then the plan, and finishing it is remembered', () => {
    render(<App />);
    expect(screen.getByRole('dialog', { name: 'Les joueurs' })).toBeTruthy();
    expect(tour()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: "C'est parti" }));

    // A welcome first, in the middle of the screen (nothing spotlighted).
    expect(screen.getByRole('dialog', { name: 'Bienvenue' })).toBeTruthy();
    expect(screen.getByText(/Tarot Coach vous fait jouer au Tarot/)).toBeTruthy();
    expect(document.querySelector('.tour__spot')).toBeNull();
    next();
    expect(screen.getByRole('dialog', { name: 'Le coach' })).toBeTruthy();
    expect(screen.getByText(`2 / ${TOUR_STEPS.length}`)).toBeTruthy();
    // The coach and the plan stops exist on the table.
    expect(document.querySelector(TOUR_STEPS[1].target!)?.querySelector('button[aria-label="Conseil"]')).toBeTruthy();
    expect(document.querySelector(TOUR_STEPS[2].target!)?.querySelector('button[aria-label="Plan de jeu"]')).toBeTruthy();
    next();
    expect(screen.getByRole('dialog', { name: 'Le plan de jeu' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Précédent' }));
    expect(screen.getByRole('dialog', { name: 'Le coach' })).toBeTruthy();
    for (let i = 2; i < TOUR_STEPS.length; i++) next();
    expect(screen.queryByRole('button', { name: 'Passer' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'C’est parti' }));
    expect(tour()).toBeNull();
    expect(localStorage.getItem(TOUR_DONE_KEY)).toBe('1');

    cleanup();
    render(<App />);
    expect(tour()).toBeNull();
  });

  it('« Passer » and Escape end it for good; the menu replays it', () => {
    localStorage.setItem(NAMES_ASKED_KEY, '1');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Passer' }));
    expect(tour()).toBeNull();
    expect(localStorage.getItem(TOUR_DONE_KEY)).toBe('1');

    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Visite guidée' }));
    expect(screen.getByRole('dialog', { name: 'Bienvenue' })).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(tour()).toBeNull();
  });

  it('holds the computer players while it is open', () => {
    localStorage.setItem(NAMES_ASKED_KEY, '1');
    render(<App />);
    const status = () => document.querySelector('.center__status')?.textContent;
    const before = status();
    vi.advanceTimersByTime(20000);
    expect(status()).toBe(before);
  });
});
