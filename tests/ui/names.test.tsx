// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NAMES_ASKED_KEY, SETTINGS_KEY, loadSettings } from '../../src/app/settings';
import { SEAT_NAMES, cleanName, ofSeat, setSeatNames } from '../../src/engine/seats';
import { App } from '../../src/ui/App';

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  setSeatNames(['Vous', 'Est', 'Nord', 'Ouest']);
});

const input = (label: string) => screen.getByLabelText(label) as HTMLInputElement;

describe('player names', () => {
  it('first launch offers « Les joueurs » once; keeping the defaults also counts as answered', () => {
    render(<App />);
    expect(screen.getByRole('dialog', { name: 'Les joueurs' })).toBeTruthy();
    expect(input('En face').value).toBe('Nord');
    fireEvent.click(screen.getByRole('button', { name: "C'est parti" }));
    expect(screen.queryByRole('dialog', { name: 'Les joueurs' })).toBeNull();
    expect(localStorage.getItem(NAMES_ASKED_KEY)).toBe('1');

    cleanup();
    render(<App />);
    expect(screen.queryByRole('dialog', { name: 'Les joueurs' })).toBeNull();
  });

  it('closing the dialog (✕) also counts as answered', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(localStorage.getItem(NAMES_ASKED_KEY)).toBe('1');
  });

  it('names typed there are saved and shown on the plates; the player keeps « vous » in sentences', () => {
    render(<App />);
    fireEvent.input(input('Vous'), { target: { value: 'Camille' } });
    fireEvent.input(input('En face'), { target: { value: 'Hélène' } });
    fireEvent.click(screen.getByRole('button', { name: "C'est parti" }));
    expect(loadSettings().names).toEqual(['Camille', 'Est', 'Hélène', 'Ouest']);
    expect(document.querySelector('.plate--top .plate__label')!.textContent).toBe('Hélène');
    expect(document.querySelector('.plate--bottom .plate__label')!.textContent).toBe('Camille');
  });

  it('can be changed later in Paramètres', () => {
    localStorage.setItem(NAMES_ASKED_KEY, '1');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    fireEvent.click(screen.getByText('Paramètres'));
    fireEvent.input(input('À gauche'), { target: { value: 'Paul' } });
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY)!).names[3]).toBe('Paul');
    expect(document.querySelector('.plate--left .plate__label')!.textContent).toBe('Paul');
  });

  it('a blank name falls back to its default; long names are cut; « de » elides before a vowel', () => {
    expect(cleanName('   ', 2)).toBe('Nord');
    expect(cleanName('Maximilien-Alexandre', 1)).toHaveLength(16);
    setSeatNames(['', 'Est', 'Hélène', 'Paul']);
    expect(SEAT_NAMES[0]).toBe('Vous');
    expect(ofSeat(1)).toBe("d'Est");
    expect(ofSeat(2)).toBe("d'Hélène");
    expect(ofSeat(3)).toBe('de Paul');
  });

  it('a damaged names setting falls back to the defaults', () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ names: ['a', 2] }));
    expect(loadSettings().names).toEqual(['Vous', 'Est', 'Nord', 'Ouest']);
  });
});
