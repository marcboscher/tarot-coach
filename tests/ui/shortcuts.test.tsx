// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newMatch } from '../../src/app/match';
import { save } from '../../src/app/store';
import { DEFAULT_SETTINGS } from '../../src/app/settings';
import { App } from '../../src/ui/App';
import { fanTilt } from '../../src/ui/Hand';
import { Settings } from '../../src/ui/Settings';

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

const dialog = (name: string) => screen.queryByRole('dialog', { name });
const key = (k: string, target: Window | Element = window, init: KeyboardEventInit = {}) =>
  act(() => void fireEvent.keyDown(target, { key: k, bubbles: true, ...init }));

describe('keyboard shortcuts', () => {
  beforeEach(() => {
    save(newMatch(12345, 3)); // dealer 3: you speak first
    render(<App />);
  });

  it('C opens « Conseil » and P « Plan de jeu »; Escape closes them', async () => {
    await key('c');
    expect(dialog('Conseil')).toBeTruthy();
    await key('Escape', document.body);
    expect(dialog('Conseil')).toBeNull();
    await key('P'); // either case
    expect(dialog('Plan de jeu')).toBeTruthy();
    await key('Escape', document.body);
    expect(dialog('Plan de jeu')).toBeNull();
  });

  it('nothing fires while a dialog is open, with a modifier key, or while typing in a field', async () => {
    await key('p');
    expect(dialog('Plan de jeu')).toBeTruthy();
    await key('c'); // the plan is open: C waits
    expect(dialog('Conseil')).toBeNull();
    await key('Escape', document.body);

    await key('c', window, { ctrlKey: true }); // Ctrl+C is the browser's
    await key('p', window, { metaKey: true });
    expect(dialog('Conseil')).toBeNull();
    expect(dialog('Plan de jeu')).toBeNull();

    const input = document.createElement('input');
    document.body.appendChild(input);
    await key('c', input);
    expect(dialog('Conseil')).toBeNull();
    input.remove();
  });

  it('a shortcut does nothing when its button is unavailable', async () => {
    const last = screen.getByRole('button', { name: 'Dernier pli' }) as HTMLButtonElement;
    expect(last.disabled).toBe(true); // no trick yet
    await key('d');
    expect(dialog('Dernier pli')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Passe' })); // now a computer is to speak
    expect((screen.getByRole('button', { name: 'Conseil' }) as HTMLButtonElement).disabled).toBe(true);
    await key('c');
    expect(dialog('Conseil')).toBeNull();
  });

  it('the icon buttons carry their shortcut', () => {
    const keys = (name: string) => screen.getByRole('button', { name }).getAttribute('aria-keyshortcuts');
    expect(keys('Conseil')).toBe('C');
    expect(keys('Plan de jeu')).toBe('P');
    expect(keys('Dernier pli')).toBe('D');
    // All three live in the player's tray, with the name plate and the hand.
    const tray = screen.getByRole('region', { name: 'Votre jeu' });
    for (const name of ['Conseil', 'Plan de jeu', 'Dernier pli']) expect(tray.contains(screen.getByRole('button', { name }))).toBe(true);
    expect(tray.querySelector('.plate--bottom')).toBeTruthy();
    expect(tray.querySelector('.hand')).toBeTruthy();
  });
});

describe('opponents', () => {
  it('each shows a fan of card backs, one per card left, and never a face', () => {
    const m = newMatch(12345, 3);
    save(m);
    render(<App />);
    for (const [pos, seat] of [['right', 1], ['top', 2], ['left', 3]] as const) {
      const fan = document.querySelector(`.backs--${pos}`)!;
      const cards = [...fan.querySelectorAll<HTMLImageElement>('img')];
      expect(cards).toHaveLength(m.current.hands[seat].length);
      expect(cards.every((c) => c.src.endsWith('cards/back.webp'))).toBe(true);
      expect(fan.getAttribute('aria-label')).toBe(`${cards.length} cartes`);
    }
    // No face of a card the player does not hold anywhere on the table.
    const mine = new Set<string>(m.current.hands[0]);
    const faces = [...document.querySelectorAll<HTMLImageElement>('img.card__img')].map((i) => i.src.split('/').pop()!.replace('.webp', ''));
    expect(faces.length).toBe(mine.size);
    expect(faces.every((f) => mine.has(f))).toBe(true);
  });
});

describe('Paramètres', () => {
  it('lists the keyboard shortcuts', () => {
    render(<Settings settings={DEFAULT_SETTINGS} onChange={() => {}} onClose={() => {}} />);
    const section = screen.getByRole('region', { name: 'Raccourcis clavier' });
    const text = section.textContent!;
    for (const s of ['C', 'P', 'D', 'Espace', 'Entrée', 'Échap', 'Conseil', 'Plan de jeu', 'Dernier pli', 'Continuer']) expect(text).toContain(s);
  });
});

describe('fanTilt', () => {
  it('flattens the fan when the row leaves no room at its ends', () => {
    expect(fanTilt(1, 90, 100)).toBe(0);
    expect(fanTilt(15, 90, 200)).toBeCloseTo(7 * (14 / 15), 5); // roomy: the gentle default
    expect(fanTilt(15, 90, 0)).toBe(0); // row as wide as the tray: flat
    const tight = fanTilt(15, 90, 10);
    expect(tight).toBeGreaterThan(0);
    expect(tight).toBeLessThan(4);
  });
});
