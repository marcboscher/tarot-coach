// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/preact';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { humanAct, isHumanTurn, stepComputer } from '../../src/app/controller';
import { type Match, newMatch } from '../../src/app/match';
import { save } from '../../src/app/store';
import { useMatch } from '../../src/ui/useMatch';

/** A match in deal 0 where a computer took Prise/Garde: the chien is shown (chienKey '0-0'). */
function chienShown(): Match {
  for (let seed = 1; seed < 500; seed++) {
    let m = newMatch(seed);
    while (m.current.phase === 'bidding') m = isHumanTurn(m) ? humanAct(m, { type: 'bid', seat: 0, bid: 'passe' }) : stepComputer(m);
    if (m.current.phase === 'ecart' && m.current.taker !== 0 && (m.current.contract === 'prise' || m.current.contract === 'garde')) return m;
  }
  throw new Error('no seed found');
}

const fresh = vi.hoisted(() => ({ match: null as Match | null }));
vi.mock('../../src/app/match', async (orig) => {
  const mod = await orig<typeof import('../../src/app/match')>();
  return { ...mod, newMatch: (...args: Parameters<typeof mod.newMatch>) => (args.length === 0 && fresh.match ? fresh.match : mod.newMatch(...args)) };
});

beforeEach(() => localStorage.clear());

describe('useMatch', () => {
  it('newGame resets the acknowledged chien: a new match showing a chien waits for "Continuer" again', () => {
    const m = chienShown();
    save(m);
    fresh.match = m; // the new game also opens on a shown chien in deal 0 (same chien key)
    const { result } = renderHook(() => useMatch(700, true));
    expect(result.current.chienPending).toBe(true);
    act(() => result.current.ackChien());
    expect(result.current.chienPending).toBe(false);
    act(() => result.current.newGame());
    expect(result.current.chienPending).toBe(true);
  });
});
