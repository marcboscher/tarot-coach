export interface Settings {
  coachLevel: 'conseil' | 'auto';
  liveFlags: boolean;
  showIndex: 'auto' | 'toujours' | 'jamais';
  aiSpeedMs: number;
  /** After each completed trick: wait for the player's click, or move on by itself (slowly or quickly). */
  afterTrick: AfterTrick;
  /** Ask « Annoncer un chelem ? » after taking. Off: the answer is « non » without asking (a chelem is very rare). */
  askChelem: boolean;
}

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
    return merged;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: Settings): void {
  try {
    storage()?.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* quota / private mode: settings simply do not persist */
  }
}
