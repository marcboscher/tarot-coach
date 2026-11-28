import { MATCH_VERSION, type Match } from './match';

export const MATCH_KEY = 'tarot-coach/v1';

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** Persists the match; silently does nothing when storage is unavailable (Safari private mode, quota). */
export function save(m: Match): void {
  try {
    storage()?.setItem(MATCH_KEY, JSON.stringify(m));
  } catch {
    /* ignore */
  }
}

/** The saved match, or null when missing, corrupt, or from another version. Never throws. */
export function load(): Match | null {
  try {
    const raw = storage()?.getItem(MATCH_KEY);
    if (!raw) return null;
    const m = JSON.parse(raw) as Partial<Match> | null;
    if (!m || typeof m !== 'object' || m.version !== MATCH_VERSION) return null;
    if (!m.current || !Array.isArray(m.snapshots) || !Array.isArray(m.deals) || !Array.isArray(m.totals) || !Array.isArray(m.decisions)) return null;
    if (typeof m.seed !== 'number' || typeof m.redeals !== 'number') return null;
    if (!Array.isArray(m.current.hands) || m.current.hands.length !== 4 || !m.current.hands.every(Array.isArray)) return null;
    return m as Match;
  } catch {
    return null;
  }
}

export function clear(): void {
  try {
    storage()?.removeItem(MATCH_KEY);
  } catch {
    /* ignore */
  }
}
