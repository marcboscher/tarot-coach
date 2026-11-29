// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/preact';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { humanAct, isHumanTurn, stepComputer } from '../../src/app/controller';
import { type Match, newMatch } from '../../src/app/match';
import { save } from '../../src/app/store';
import { skipChelemQuestion, useMatch } from '../../src/ui/useMatch';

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

describe('chelem question off (setting « Proposer d\'annoncer un chelem »)', () => {
  /** A match where the player has just taken a Garde Contre: the chelem question is next. */
  function playerTakes(): Match {
    for (let seed = 1; seed < 500; seed++) {
      let m = newMatch(seed);
      while (m.current.phase === 'bidding') {
        if (!isHumanTurn(m)) m = stepComputer(m);
        else {
          try {
            m = humanAct(m, { type: 'bid', seat: 0, bid: 'garde_contre' });
          } catch {
            m = humanAct(m, { type: 'bid', seat: 0, bid: 'passe' });
          }
        }
      }
      if (m.current.phase === 'announce' && m.current.taker === 0) return m;
    }
    throw new Error('no seed found');
  }

  it('skipChelemQuestion answers « non » without an undo step or a review entry', () => {
    const m = playerTakes();
    const next = skipChelemQuestion(m);
    expect(next.current.phase).toBe('play');
    expect(next.current.chelemAnnounced).toBe(false);
    expect(next.snapshots).toBe(m.snapshots);
    expect(next.decisions).toBe(m.decisions);
  });

  it('leaves every other state alone', () => {
    const m = chienShown(); // a computer took
    expect(skipChelemQuestion(m)).toBe(m);
  });
});
