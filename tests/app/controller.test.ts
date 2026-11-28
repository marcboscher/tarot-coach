import { beforeEach, describe, expect, it, vi } from 'vitest';
import { humanAct, isDealOver, isHumanTurn, needsComputer, nextDeal, stepComputer, undo } from '../../src/app/controller';
import { type Match, newMatch } from '../../src/app/match';
import { load, save } from '../../src/app/store';
import { IllegalAction, legalActions } from '../../src/engine/game';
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

/** First match (over seeds) whose current state satisfies `ok`, advancing with `adv`. */
function find(ok: (m: Match) => boolean): Match {
  for (let seed = 1; seed < 200; seed++) {
    let m = newMatch(seed);
    for (let g = 0; g < 400 && !isDealOver(m); g++) {
      if (ok(m)) return m;
      m = step(m);
    }
    if (ok(m)) return m;
  }
  throw new Error('condition never reached');
}

describe('stepComputer / helpers', () => {
  it('applies exactly one action when a computer seat is pending', () => {
    const m = find((x) => needsComputer(x) && x.current.phase === 'bidding');
    const before = m.current.bids.length;
    expect(stepComputer(m).current.bids.length).toBe(before + 1);
  });

  it('does nothing when the human is pending or the deal is over', () => {
    const h = find(isHumanTurn);
    expect(stepComputer(h)).toBe(h);
    const over = runDeal(h);
    expect(isDealOver(over)).not.toBeNull();
    expect(stepComputer(over)).toBe(over);
  });

  it('isDealOver reports done / redeal / null', () => {
    expect(isDealOver(newMatch(1))).toBe(newMatch(1).current.phase === 'redeal' ? 'redeal' : null);
    const done = find((x) => x.current.phase === 'play');
    expect(isDealOver(done)).toBeNull();
    expect(isDealOver(runDeal(done))).toBe('done');
  });

  it('humanAct rejects a computer seat and an illegal action, recording nothing', () => {
    const m = find(isHumanTurn);
    expect(() => humanAct(m, { type: 'bid', seat: 1, bid: 'prise' })).toThrow(IllegalAction);
    const c = find((x) => needsComputer(x));
    expect(() => humanAct(c, { type: 'bid', seat: 0, bid: 'prise' })).toThrow(IllegalAction);
    expect(() => humanAct(m, { type: 'play', seat: 0, card: 'T21' })).toThrow(IllegalAction);
    expect(m.decisions).toHaveLength(0);
    expect(m.snapshots).toHaveLength(0);
  });

  it('humanAct records both scores from the same ranking, the deal seed and the trick number', () => {
    const m = find((x) => isHumanTurn(x) && x.current.phase === 'play' && legalActions(x.current).filter((a) => a.type === 'play').length > 1);
    const d = decide(infoSet(m.current, 0));
    const other = d.ranked[d.ranked.length - 1];
    const r = humanAct(m, other.action).decisions.at(-1)!;
    expect(r.coachAction).toEqual(d.action);
    expect(r.coachScore).toBe(d.ranked[0].score);
    expect(r.humanScore).toBe(other.score);
    expect(r.dealSeed).toBe(m.current.seed);
    expect(r.trickNo).toBe(m.current.tricks.length);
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

  it('undo during bidding restores the pre-bid state', () => {
    const before = find((x) => isHumanTurn(x) && x.current.phase === 'bidding');
    const m = humanAct(before, humanChoice(before));
    expect(m.current.bids).toHaveLength(before.current.bids.length + 1);
    const u = undo(m);
    expect(u.current).toEqual(before.current);
    expect(u.decisions[0]).toMatchObject({ phase: 'bidding', undone: true });
  });

  it('undo during the écart restores the 24-card hand and no écart', () => {
    const before = find((x) => isHumanTurn(x) && x.current.phase === 'ecart');
    expect(before.current.hands[0]).toHaveLength(24);
    const m = humanAct(before, humanChoice(before));
    expect(m.current.ecart).toHaveLength(6);
    const u = undo(m);
    expect(u.current).toEqual(before.current);
    expect(u.current.ecart).toHaveLength(0);
    expect(u.decisions[u.decisions.length - 1]).toMatchObject({ phase: 'ecart', undone: true });
  });

  it('undo after nextDeal is a no-op', () => {
    const m = nextDeal(runDeal(find(isHumanTurn)));
    expect(m.snapshots).toHaveLength(0);
    expect(undo(m)).toBe(m);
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
    let m: Match | null = null;
    for (let seed = 1; seed < 300 && !m; seed++) {
      let x = newMatch(seed);
      for (let g = 0; g < 400 && !isDealOver(x); g++) x = step(x);
      if (x.current.phase === 'redeal') m = x;
    }
    expect(m).not.toBeNull();
    const found = m as Match;
    expect(found.current.redealReason).toBeDefined();
    const r = nextDeal(found);
    expect(r.current.dealer).toBe(found.current.dealer);
    expect(r.current.seed).not.toBe(found.current.seed);
    expect(r.deals).toHaveLength(0);
    expect(r.snapshots).toHaveLength(0);
    expect(r.redeals).toBe(found.redeals + 1);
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

  it('nextDeal keeps only the new deal\'s decisions, so the save stays bounded over 40 deals', () => {
    let m = newMatch(33);
    let played = 0;
    let guard = 0;
    const sizes: number[] = [];
    while (played < 40 && guard++ < 200) {
      m = runDeal(m);
      const wasDone = m.current.phase === 'done';
      if (wasDone) {
        // The end-of-deal review still sees the finished deal's decisions before nextDeal.
        expect(m.decisions.some((d) => d.dealIndex === m.deals.length)).toBe(true);
      }
      m = nextDeal(m);
      if (wasDone) played++;
      expect(m.decisions.every((d) => d.dealIndex === m.deals.length && d.dealSeed === m.current.seed)).toBe(true);
      expect(save(m)).toBe(true);
      sizes.push(JSON.stringify(m).length);
    }
    expect(m.deals).toHaveLength(40);
    // Only the deal summaries (~100 bytes each) accumulate: far below Safari's ~5 MB quota.
    expect(Math.max(...sizes)).toBeLessThan(40_000);
    expect(sizes[sizes.length - 1] - sizes[0]).toBeLessThan(40 * 200);
  });

  it('nextDeal is a no-op mid-deal', () => {
    const m = newMatch(2);
    expect(nextDeal(m)).toBe(m);
  });
});
