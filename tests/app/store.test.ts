import { beforeEach, describe, expect, it, vi } from 'vitest';
import { newMatch } from '../../src/app/match';
import { MATCH_KEY, load, save } from '../../src/app/store';
import { DEFAULT_SETTINGS, SETTINGS_KEY, loadSettings, saveSettings } from '../../src/app/settings';

function stubStorage(): Map<string, string> {
  const data = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  });
  return data;
}

describe('store', () => {
  let data: Map<string, string>;
  beforeEach(() => {
    data = stubStorage();
  });

  it('round-trips a match', () => {
    const m = newMatch(42);
    expect(save(m)).toBe(true);
    expect(load()).toEqual(m);
  });

  it('returns null when missing, corrupt, or from another version', () => {
    expect(load()).toBeNull();
    data.set(MATCH_KEY, '{not json');
    expect(load()).toBeNull();
    data.set(MATCH_KEY, JSON.stringify({ ...newMatch(1), version: 2 }));
    expect(load()).toBeNull();
    data.set(MATCH_KEY, 'null');
    expect(load()).toBeNull();
    const ok = newMatch(1);
    data.set(MATCH_KEY, JSON.stringify({ ...ok, seed: 'x' }));
    expect(load()).toBeNull();
    data.set(MATCH_KEY, JSON.stringify({ ...ok, redeals: undefined }));
    expect(load()).toBeNull();
    data.set(MATCH_KEY, JSON.stringify({ ...ok, current: { ...ok.current, hands: [[], []] } }));
    expect(load()).toBeNull();
  });

  it('survives a storage that throws (Safari private mode)', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    });
    expect(() => save(newMatch(1))).not.toThrow();
    expect(save(newMatch(1))).toBe(false);
    expect(load()).toBeNull();
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('works when localStorage does not exist at all', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(() => save(newMatch(1))).not.toThrow();
    expect(save(newMatch(1))).toBe(false);
    expect(load()).toBeNull();
  });
});

describe('settings', () => {
  beforeEach(() => {
    stubStorage();
  });

  it('defaults, and merges a stored partial over them', () => {
    expect(loadSettings()).toEqual({ coachLevel: 'conseil', liveFlags: false, showIndex: 'auto', aiSpeedMs: 700, afterTrick: 'clic', askChelem: false, names: ['Vous', 'Est', 'Nord', 'Ouest'] });
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ aiSpeedMs: 300, liveFlags: true }));
    expect(loadSettings()).toEqual({ ...DEFAULT_SETTINGS, aiSpeedMs: 300, liveFlags: true });
  });

  it('afterTrick: stored choice kept, an unknown value falls back to "clic"', () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ afterTrick: 'lent' }));
    expect(loadSettings().afterTrick).toBe('lent');
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ afterTrick: 'n/a' }));
    expect(loadSettings().afterTrick).toBe('clic');
  });

  it('save then load; corrupt JSON gives defaults', () => {
    saveSettings({ ...DEFAULT_SETTINGS, coachLevel: 'auto' });
    expect(loadSettings().coachLevel).toBe('auto');
    localStorage.setItem(SETTINGS_KEY, '}{');
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });
});

describe('askChelem setting', () => {
  it('is off by default, and a stored non-boolean falls back to off', () => {
    expect(DEFAULT_SETTINGS.askChelem).toBe(false);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ askChelem: 'oui' }));
    expect(loadSettings().askChelem).toBe(false);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ askChelem: true }));
    expect(loadSettings().askChelem).toBe(true);
  });
});
