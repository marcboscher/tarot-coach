import { describe, expect, it } from 'vitest';
import { points } from '../../src/engine/cards';
import { type GameState, IllegalAction, apply, finalPiles, newDeal, pendingActor } from '../../src/engine/game';
import { makeRng } from '../../src/engine/rng';
import { infoSet } from '../../src/knowledge/infoset';
import { decide } from '../../src/strategy/decide';

const DEALS = 500;

function playOut(seed: number): GameState {
  const rngs = [0, 1, 2, 3].map((seat) => makeRng(seed * 7 + seat));
  let s = newDeal(seed, seed % 4);
  for (let guard = 0; pendingActor(s) !== null; guard++) {
    if (guard > 200) throw new Error(`deal ${seed} does not end`);
    const actor = pendingActor(s) as number;
    s = apply(s, decide(infoSet(s, actor), { rng: rngs[actor] }).action);
  }
  return s;
}

describe('self-play', () => {
  it(`${DEALS} deals with four computer players`, () => {
    const contracts: Record<string, number> = {};
    let played = 0;
    let takerWins = 0;
    const wins: Record<string, number> = {};
    for (let seed = 1; seed <= DEALS; seed++) {
      let s: GameState;
      try {
        s = playOut(seed);
      } catch (e) {
        if (e instanceof IllegalAction) throw new Error(`deal ${seed}: IllegalAction ${e.message}`);
        throw e;
      }
      expect(['done', 'redeal']).toContain(s.phase);
      if (s.phase === 'redeal') {
        contracts[`redeal:${s.redealReason}`] = (contracts[`redeal:${s.redealReason}`] ?? 0) + 1;
        continue;
      }
      const piles = finalPiles(s);
      expect(new Set([...piles.taker, ...piles.defense]).size, `deal ${seed}`).toBe(78);
      expect(piles.taker.length + piles.defense.length, `deal ${seed}`).toBe(78);
      const total = (cs: string[]) => cs.reduce((n, c) => n + points(c), 0);
      expect(total(piles.taker) + piles.excuseAdjust.taker + total(piles.defense) + piles.excuseAdjust.defense, `deal ${seed}`).toBe(91);
      const score = s.score!;
      expect(score.deltas.reduce((a, b) => a + b, 0), `deal ${seed}`).toBe(0);
      contracts[s.contract!] = (contracts[s.contract!] ?? 0) + 1;
      played++;
      if (score.won) {
        takerWins++;
        wins[s.contract!] = (wins[s.contract!] ?? 0) + 1;
      }
    }
    const rate = takerWins / played;
    if (process.env.TAROT_SIM_REPORT) {
      const pct = (n: number, d: number) => `${((100 * n) / d).toFixed(1)}%`;
      const perContract = Object.keys(wins).length === 0 ? '' : Object.entries(contracts).filter(([k]) => !k.startsWith('redeal')).map(([k, n]) => `${k} ${pct(wins[k] ?? 0, n)}`).join(', ');
      console.log(`self-play: ${played} played, contracts ${JSON.stringify(contracts)}, all-pass ${pct(contracts['redeal:all-pass'] ?? 0, DEALS)}, taker wins ${pct(takerWins, played)} (${perContract})`);
    }
    expect(contracts['redeal:all-pass'] ?? 0).toBeLessThanOrEqual(0.3 * DEALS);
    expect((contracts.garde ?? 0) / played).toBeGreaterThanOrEqual(0.15);
    expect((contracts.garde_sans ?? 0) + (contracts.garde_contre ?? 0)).toBeGreaterThanOrEqual(1);
    expect(rate).toBeGreaterThanOrEqual(0.35);
    expect(rate).toBeLessThanOrEqual(0.75);
  }, 60_000);
});
