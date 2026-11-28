export interface Settings {
  coachLevel: 'conseil' | 'auto';
  bidGuide: boolean;
  liveFlags: boolean;
  showIndex: 'auto' | 'toujours' | 'jamais';
  aiSpeedMs: number;
}

export const SETTINGS_KEY = 'tarot-coach/settings';

export const DEFAULT_SETTINGS: Settings = {
  coachLevel: 'conseil',
  bidGuide: true,
  liveFlags: false,
  showIndex: 'auto',
  aiSpeedMs: 700,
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
    return { ...DEFAULT_SETTINGS, ...(stored as Partial<Settings>) };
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
