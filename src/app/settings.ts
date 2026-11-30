export interface Settings {
  coachLevel: 'conseil' | 'auto';
  liveFlags: boolean;
  showIndex: 'auto' | 'toujours' | 'jamais';
  aiSpeedMs: number;
  /** After each completed trick: wait for the player's click, or move on by itself (slowly or quickly). */
  afterTrick: AfterTrick;
  /** Ask « Annoncer un chelem ? » after taking. Off: the answer is « non » without asking (a chelem is very rare). */
  askChelem: boolean;
  /** Player names, by seat (0 you, 1 right, 2 across, 3 left), as typed; blanks fall back to the defaults on screen. */
  names: string[];
}

import { DEFAULT_NAMES } from '../engine/seats';

export type AfterTrick = 'clic' | 'lent' | 'rapide';
const AFTER_TRICK: readonly AfterTrick[] = ['clic', 'lent', 'rapide'];

export const SETTINGS_KEY = 'tarot-coach/settings';

export const DEFAULT_SETTINGS: Settings = {
  coachLevel: 'conseil',
  liveFlags: false,
  showIndex: 'auto',
  aiSpeedMs: 700,
  afterTrick: 'clic',
  askChelem: false,
  names: [...DEFAULT_NAMES],
};

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function loadSettings(): Settings {
  try {
    const raw = storage()?.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const stored: unknown = JSON.parse(raw);
    if (typeof stored !== 'object' || stored === null || Array.isArray(stored)) return { ...DEFAULT_SETTINGS };
    const merged = { ...DEFAULT_SETTINGS, ...(stored as Partial<Settings>) };
    if (!AFTER_TRICK.includes(merged.afterTrick)) merged.afterTrick = DEFAULT_SETTINGS.afterTrick;
    if (typeof merged.askChelem !== 'boolean') merged.askChelem = DEFAULT_SETTINGS.askChelem;
    if (!Array.isArray(merged.names) || merged.names.length !== 4 || !merged.names.every((n) => typeof n === 'string')) merged.names = [...DEFAULT_NAMES];
    return merged;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/** Set once the player has seen the « Les joueurs » dialog (whatever they chose): it is never offered again. */
export const NAMES_ASKED_KEY = 'tarot-coach/names-asked';

export function namesAsked(): boolean {
  try {
    const st = storage();
    return !st || st.getItem(NAMES_ASKED_KEY) === '1'; // no storage: do not ask on every launch
  } catch {
    return true; // no storage: do not ask on every launch
  }
}

export function markNamesAsked(): void {
  try {
    storage()?.setItem(NAMES_ASKED_KEY, '1');
  } catch {
    /* no storage */
  }
}

/** Set once the guided tour has been completed or skipped: it never starts by itself again (the menu can replay it). */
export const TOUR_DONE_KEY = 'tarot-coach/tour-done';

export function tourDone(): boolean {
  try {
    const st = storage();
    return !st || st.getItem(TOUR_DONE_KEY) === '1'; // no storage: do not show it on every launch
  } catch {
    return true;
  }
}

export function markTourDone(): void {
  try {
    storage()?.setItem(TOUR_DONE_KEY, '1');
  } catch {
    /* no storage */
  }
}

export function saveSettings(s: Settings): void {
  try {
    storage()?.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* quota / private mode: settings simply do not persist */
  }
}
