// Self-play statistics for tuning the heuristic weights (Task 23).
//
//   node scripts/tune.mjs [--deals 5000] [--coverage 300] [--weights '{"GEN-05":1.5,"DEF-47":0.8}'] [--uncovered 0]
//
// Plays `--deals` deals with four computer players (same seeds and rngs as tests/sim/selfplay.test.ts) and
// prints the contract mix, the all-pass rate, the taker's win rate per contract and the average taker score.
// On the first `--coverage` deals it also asks the coach for seat 0's advice at each of its decisions and
// reports how often a real choice (more than one legal card) is explained by at least one specific reason
// (anything but the neutral fallback), plus the écart advice falling back to the neutral line.
// `--weights` multiplies the weight of every reason of a heuristic id (a weight vector to try); `--uncovered N`
// prints N sample uncovered play situations (hand, trick, legal cards) to find the next heuristic to write.
// TypeScript sources are loaded through Vite's SSR loader, so no build step is needed.

import { createServer } from 'vite';

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

const DEALS = Number(arg('deals', 5000));
const COVERAGE = Number(arg('coverage', 300));
const WEIGHTS = JSON.parse(arg('weights', '{}'));
const SAMPLES = Number(arg('uncovered', 0));

const server = await createServer({
  configFile: false, root: process.cwd(), appType: 'custom', logLevel: 'error',
  server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true },
});
try {
  const load = (p) => server.ssrLoadModule(p);
  const { apply, newDeal, pendingActor } = await load('/src/engine/game.ts');
  const { makeRng } = await load('/src/engine/rng.ts');
  const { infoSet } = await load('/src/knowledge/infoset.ts');
  const { decide } = await load('/src/strategy/decide.ts');
  const { HEURISTICS } = await load('/src/strategy/heuristics/index.ts');
  const { adviceFrom } = await load('/src/coach/advise.ts');
  const { buildPlayCtx } = await load('/src/strategy/heuristics/index.ts');
  const { winsNow, opponentWinning } = await load('/src/strategy/heuristics/util.ts');
  const { isTrump, suitOf } = await load('/src/engine/cards.ts');

  // Apply the weight vector by wrapping each heuristic's score.
  for (const h of HEURISTICS) {
    const k = WEIGHTS[h.id];
    if (k === undefined) continue;
    const score = h.score;
    h.score = function (ctx, card) {
      const r = score.call(this, ctx, card);
      return r ? { ...r, weight: r.weight * k } : r;
    };
  }

  const contracts = {};
  const wins = {};
  let played = 0;
  let allPass = 0;
  let takerScore = 0;
  const cov = { choices: 0, covered: 0, ecart: 0, ecartNeutral: 0, bySeat: { taker: [0, 0], defense: [0, 0] } };
  const samples = [];
  const kinds = {};
  let conflicts = 0;
  const conflictIds = {};

  for (let seed = 1; seed <= DEALS; seed++) {
    const rngs = [0, 1, 2, 3].map((seat) => makeRng(seed * 7 + seat));
    let s = newDeal(seed, seed % 4);
    for (let guard = 0; pendingActor(s) !== null; guard++) {
      if (guard > 200) throw new Error(`deal ${seed} does not end`);
      const actor = pendingActor(s);
      const info = infoSet(s, actor);
      if (actor === 0 && seed <= COVERAGE) measure(info);
      s = apply(s, decide(info, { rng: rngs[actor] }).action);
    }
    if (s.phase === 'redeal') {
      if (s.redealReason === 'all-pass') allPass++;
      continue;
    }
    played++;
    contracts[s.contract] = (contracts[s.contract] ?? 0) + 1;
    if (s.score.won) wins[s.contract] = (wins[s.contract] ?? 0) + 1;
    takerScore += s.score.deltas[s.taker];
  }

  function measure(info) {
    const d = decide(info);
    const advice = adviceFrom(info, d);
    const specific = advice.why.some((r) => r.id !== 'NEUTRE' && r.weight > 0);
    if (advice.recommended.type === 'ecart') {
      cov.ecart++;
      if (!specific) cov.ecartNeutral++;
      return;
    }
    if (advice.recommended.type !== 'play' || d.ranked.length < 2) return;
    cov.choices++;
    for (const r of d.ranked) {
      const signs = new Set(r.reasons.filter((x) => x.weight !== 0).map((x) => Math.sign(x.weight)));
      if (signs.size > 1) {
        conflicts++;
        const key = r.reasons.filter((x) => x.weight !== 0).map((x) => `${x.id}${x.weight > 0 ? '+' : '-'}`).sort().join(' ');
        conflictIds[key] = (conflictIds[key] ?? 0) + 1;
      }
    }
    const role = info.seat === info.taker ? 'taker' : 'defense';
    cov.bySeat[role][1]++;
    if (specific) {
      cov.covered++;
      cov.bySeat[role][0]++;
    } else {
      const k = kind(info);
      kinds[k] = (kinds[k] ?? 0) + 1;
    }
    if (!specific && samples.length < SAMPLES) {
      const trick = info.tricks[info.tricks.length - 1];
      samples.push({ role, trickNo: info.tricks.length, hand: info.hand.join(' '), trick: trick.cards.map((p) => `${p.seat}:${p.card}`).join(' '), legal: d.ranked.map((r) => `${r.action.card}(${r.score})`).join(' ') });
    }
  }

  function kind(info) {
    const ctx = buildPlayCtx(info);
    if (ctx.trick.length === 0) return `${ctx.role} lead`;
    const led = ctx.trick.find((p) => p.card !== 'EX')?.card;
    const real = ctx.legal.filter((c) => c !== 'EX');
    const how = !led ? 'after-excuse' : real.every((c) => suitOf(c) === suitOf(led)) ? (isTrump(led) ? 'trump-follow' : 'follow-suit') : real.every(isTrump) ? 'ruff' : 'discard';
    const who = ctx.partnerWinning ? 'partner-wins' : opponentWinning(ctx) ? 'opp-wins' : 'none';
    const can = real.some((c) => winsNow(ctx, c)) ? 'can-win' : 'cannot-win';
    return `${ctx.role} ${how} ${who} ${can} pos${ctx.seatPosition}`;
  }

  const pct = (n, d) => (d === 0 ? '-' : `${((100 * n) / d).toFixed(1)}%`);

  // The advice benchmark (tests/benchmark), with the same weight vector.
  const { SITUATIONS } = await load('/tests/benchmark/situations.ts');
  const bench = { sourced: [0, 0], other: [0, 0], failing: [] };
  for (const x of SITUATIONS) {
    const a = decide(x.build()).action;
    const ok = typeof x.expect === 'function' ? x.expect(a) : (a.type === 'play' ? a.card : a.type === 'bid' ? a.bid : null) === x.expect;
    const k = x.confidence === 'sourced' ? 'sourced' : 'other';
    bench[k][1]++;
    if (ok) bench[k][0]++;
    else bench.failing.push(`${x.kb} ${x.id}`);
  }
  const winsTotal = Object.values(wins).reduce((a, b) => a + b, 0);
  console.log(`deals ${DEALS}: ${played} played, all-pass ${allPass} (${pct(allPass, DEALS)})`);
  console.log(`contracts: ${Object.entries(contracts).map(([k, n]) => `${k} ${n} (${pct(n, played)})`).join(', ')}`);
  console.log(`taker wins: ${pct(winsTotal, played)} overall; ${Object.entries(contracts).map(([k, n]) => `${k} ${pct(wins[k] ?? 0, n)}`).join(', ')}`);
  console.log(`average taker score per played deal: ${(takerScore / Math.max(1, played)).toFixed(1)}`);
  console.log(`coverage (seat 0, first ${Math.min(COVERAGE, DEALS)} deals): ${cov.covered}/${cov.choices} real-choice plays explained = ${pct(cov.covered, cov.choices)} (taker ${pct(...cov.bySeat.taker)}, defence ${pct(...cov.bySeat.defense)})`);
  console.log(`écart advice with only the neutral line: ${cov.ecartNeutral}/${cov.ecart}`);
  console.log(`benchmark: sourced ${bench.sourced[0]}/${bench.sourced[1]}, own/disputed ${bench.other[0]}/${bench.other[1]}${bench.failing.length > 0 ? ` (failing: ${bench.failing.join(', ')})` : ''}`);
  console.log(`sign conflicts (cards with opposite-sign reasons, seat 0 real choices): ${conflicts}`);
  for (const [k, n] of Object.entries(conflictIds).sort((a, b) => b[1] - a[1]).slice(0, 10)) console.log(`  ${n} × ${k}`);
  if (SAMPLES > 0) for (const [k, n] of Object.entries(kinds).sort((a, b) => b[1] - a[1])) console.log(`  uncovered kind ${n} × ${k}`);
  for (const x of samples) console.log(`  uncovered ${x.role} trick ${x.trickNo} | hand ${x.hand} | trick ${x.trick || '-'} | ${x.legal}`);
} finally {
  await server.close();
}
