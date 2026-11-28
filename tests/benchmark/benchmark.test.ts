import { describe, expect, it } from 'vitest';
import { adviceFrom } from '../../src/coach/advise';
import { type Action, apply, newDeal, pendingActor } from '../../src/engine/game';
import { makeRng } from '../../src/engine/rng';
import { infoSet } from '../../src/knowledge/infoset';
import { decide } from '../../src/strategy/decide';
import { SITUATIONS, type Situation } from './situations';

// The advice benchmark (Task 23): decide() must give the KB answer in every 'sourced' situation.
// 'own' and 'disputed' situations are reported (pass rate) without failing; set TAROT_BENCH_REPORT=1 to print it.

export function passes(s: Situation): boolean {
  const a = decide(s.build()).action;
  if (typeof s.expect === 'function') return s.expect(a);
  return chosen(a) === s.expect;
}

function chosen(a: Action): string | null {
  return a.type === 'play' ? a.card : a.type === 'bid' ? a.bid : null;
}

describe('advice benchmark', () => {
  it('has at least 40 situations with unique ids, a KB id and a note', () => {
    expect(SITUATIONS.length).toBeGreaterThanOrEqual(40);
    expect(new Set(SITUATIONS.map((s) => s.id)).size).toBe(SITUATIONS.length);
    for (const s of SITUATIONS) {
      expect(s.kb, s.id).toMatch(/^(BID|ECA|TKR|DEF|GEN|MIS)-\d{2}$/);
      expect(s.note.length, s.id).toBeGreaterThan(10);
    }
  });

  for (const s of SITUATIONS.filter((x) => x.confidence === 'sourced')) {
    it(`${s.kb} ${s.id}`, () => {
      const a = decide(s.build()).action;
      expect(passes(s), `${s.note} — chose ${JSON.stringify(a)}`).toBe(true);
    });
  }

  it("reports the pass rate of 'own' and 'disputed' situations", () => {
    const rest = SITUATIONS.filter((s) => s.confidence !== 'sourced');
    const failed = rest.filter((s) => !passes(s));
    if (process.env.TAROT_BENCH_REPORT) {
      console.log(`benchmark own/disputed: ${rest.length - failed.length}/${rest.length} pass${failed.length > 0 ? ` (failing: ${failed.map((s) => `${s.kb} ${s.id}`).join(', ')})` : ''}`);
    }
    expect(rest.length).toBeGreaterThan(0);
  });
});

/** Share of seat 0's real choices (more than one legal card) whose advice gives a specific reason, over `deals` self-played deals. */
function coverage(deals: number): number {
  let choices = 0;
  let covered = 0;
  for (let seed = 1; seed <= deals; seed++) {
    const rngs = [0, 1, 2, 3].map((seat) => makeRng(seed * 7 + seat));
    let s = newDeal(seed, seed % 4);
    while (pendingActor(s) !== null) {
      const actor = pendingActor(s) as number;
      const info = infoSet(s, actor);
      if (actor === 0 && info.phase === 'play') {
        const d = decide(info);
        if (d.action.type === 'play' && d.ranked.length > 1) {
          choices++;
          if (adviceFrom(info, d).why.some((r) => r.id !== 'NEUTRE' && r.weight > 0)) covered++;
        }
      }
      s = apply(s, decide(info, { rng: rngs[actor] }).action);
    }
  }
  return covered / choices;
}

describe('advice coverage', () => {
  it('at least 80% of real card choices are explained by a specific reason (300 self-played deals, seat 0)', () => {
    expect(coverage(300)).toBeGreaterThanOrEqual(0.8);
  }, 60_000);
});
