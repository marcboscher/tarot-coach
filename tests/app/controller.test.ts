import { beforeEach, describe, expect, it, vi } from 'vitest';
import { humanAct, isHumanTurn, needsComputer, nextDeal, stepComputer, undo } from '../../src/app/controller';
import { type Match, newMatch } from '../../src/app/match';
import { load, save } from '../../src/app/store';
import { IllegalAction } from '../../src/engine/game';
import { infoSet } from '../../src/knowledge/infoset';
import { decide } from '../../src/strategy/decide';

beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  });
});

/** Scripted human: the coach's top choice. */
const humanChoice = (m: Match) => decide(infoSet(m.current, 0)).action;

/** One step of the whole table (human or computer). */
function step(m: Match): Match {
  return isHumanTurn(m) ? humanAct(m, humanChoice(m)) : stepComputer(m);
}

function runDeal(m: Match): Match {
  let guard = 0;
  while (m.current.phase !== 'done' && m.current.phase !== 'redeal') {
    m = step(m);
    if (++guard > 500) throw new Error('runaway');
  }
  return m;
}

function untilPlay(m: Match): Match {
  while (m.current.phase !== 'play') {
    m = m.current.phase === 'redeal' ? nextDeal(m) : step(m);
  }
  return m;
}

describe('stepComputer / helpers', () => {
  it('applies exactly one action, only for a computer seat', () => {
    let m = newMatch(7);
    while (!needsComputer(m) && !isHumanTurn(m)) m = nextDeal(m);
    if (isHumanTurn(m)) {
      expect(stepComputer(m)).toBe(m);
    } else {
      const before = m.current.bids.length;
      expect(stepComputer(m).current.bids.length).toBe(before + 1);
    }
  });

  it('humanAct lets IllegalAction propagate and records nothing', () => {
    const m = newMatch(7);
    const bad = { type: 'bid', seat: 0, bid: 'prise' } as const;
    if (!isHumanTurn(m)) {
      expect(() => humanAct(m, bad)).toThrow(IllegalAction);
    }
    expect(m.decisions).toHaveLength(0);
    expect(m.snapshots).toHaveLength(0);
  });
});

describe('reload mid-trick (Review Focus 2)', () => {
  it.each([1, 2, 3, 4])('seed %i: save/load deep-equals and continuing is identical', (seed) => {
    let m = untilPlay(newMatch(seed));
    // advance to the middle of a trick, a few tricks in
    let guard = 0;
    while (!(m.current.tricks.length >= 4 && m.current.tricks[m.current.tricks.length - 1].cards.length === 2)) {
      m = step(m);
      if (++guard > 300) throw new Error('no mid-trick point');
    }
    save(m);
    const loaded = load() as Match;
    expect(loaded).toEqual(m);
    expect(runDeal(loaded)).toEqual(runDeal(m));
  });

  it('computer decisions do not depend on any live state', () => {
    const m = untilPlay(newMatch(9));
    const a = isHumanTurn(m) ? m : stepComputer(m);
    const b = isHumanTurn(m) ? m : stepComputer(JSON.parse(JSON.stringify(m)));
    expect(b).toEqual(a);
  });
});

describe('undo (Review Focus 5)', () => {
  it('after human lead + 3 computer plays + new trick, restores the state before the human card', () => {
    let m = untilPlay(newMatch(5));
    let guard = 0;
    const leadsTrick = (x: Match) =>
      isHumanTurn(x) &&
      x.current.phase === 'play' &&
      x.current.tricks[x.current.tricks.length - 1].cards.length === 0 &&
      x.current.tricks.length >= 2 &&
      !decideIsPoignee(x);
    while (!leadsTrick(m)) {
      m = step(m);
      if (++guard > 300) throw new Error('human never leads');
    }
    const before = m;
    const tricksBefore = before.current.tricks.length;
    const handBefore = [...before.current.hands[0]];
    m = humanAct(m, humanChoice(m));
    const card = m.decisions[m.decisions.length - 1].humanAction;
    expect(m.snapshots).toHaveLength(before.snapshots.length + 1);
    while (needsComputer(m)) m = stepComputer(m);
    expect(m.current.tricks.length).toBe(tricksBefore + 1); // trick complete, new one started

    const u = undo(m);
    expect(u.current).toEqual(before.current);
    expect(u.current.hands[0]).toEqual(handBefore);
    expect(u.current.hands.every((h, i) => h.length === before.current.hands[i].length)).toBe(true);
    expect(u.snapshots).toHaveLength(before.snapshots.length);
    expect(u.decisions[u.decisions.length - 1]).toMatchObject({ humanAction: card, undone: true });
  });

  it('returns the match unchanged with no snapshot', () => {
    const m = newMatch(3);
    expect(undo(m)).toBe(m);
  });

  it('undoing twice walks back through decisions, marking each', () => {
    let m = untilPlay(newMatch(5));
    while (m.snapshots.length < 2) {
      m = step(m);
      if (m.current.phase === 'redeal' || m.current.phase === 'done') throw new Error('deal ended early');
    }
    const n = m.snapshots.length;
    const u = undo(undo(m));
    expect(u.snapshots).toHaveLength(n - 2);
    expect(u.decisions.filter((d) => d.undone)).toHaveLength(2);
  });
});

function decideIsPoignee(m: Match): boolean {
  return humanChoice(m).type === 'poignee';
}

describe('deals', () => {
  it('redeal keeps the dealer, changes the seed, records nothing', () => {
    let m = newMatch(1);
    let found: Match | null = null;
    for (let seed = 1; seed < 300 && !found; seed++) {
      let x = newMatch(seed);
      let guard = 0;
      while (x.current.phase !== 'redeal' && x.current.phase !== 'done' && guard++ < 400) x = step(x);
      if (x.current.phase === 'redeal') found = x;
    }
    m = found as Match;
    expect(m).not.toBeNull();
    const r = nextDeal(m);
    expect(r.current.dealer).toBe(m.current.dealer);
    expect(r.current.seed).not.toBe(m.current.seed);
    expect(r.deals).toHaveLength(0);
    expect(r.snapshots).toHaveLength(0);
  });

  it('totals accumulate, each deal sums to 0, dealer rotates, snapshots cleared', () => {
    let m = newMatch(21);
    let played = 0;
    let guard = 0;
    while (played < 4 && guard++ < 50) {
      m = runDeal(m);
      const wasDone = m.current.phase === 'done';
      const dealer = m.current.dealer;
      m = nextDeal(m);
      if (wasDone) {
        played++;
        expect(m.current.dealer).toBe((dealer + 1) % 4);
      } else {
        expect(m.current.dealer).toBe(dealer);
      }
      expect(m.snapshots).toHaveLength(0);
    }
    expect(m.deals).toHaveLength(4);
    for (const d of m.deals) expect(d.deltas.reduce((a, b) => a + b, 0)).toBe(0);
    for (let i = 0; i < 4; i++) expect(m.totals[i]).toBe(m.deals.reduce((s, d) => s + d.deltas[i], 0));
    expect(m.totals.reduce((a, b) => a + b, 0)).toBe(0);
    expect(m.deals[0]).toMatchObject({ seed: expect.any(Number), contract: expect.any(String), taker: expect.any(Number) });
  });

  it('nextDeal is a no-op mid-deal', () => {
    const m = newMatch(2);
    expect(nextDeal(m)).toBe(m);
  });
});
