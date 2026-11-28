import { type Action, type GameState, IllegalAction, apply, newDeal, pendingActor } from '../engine/game';
import { makeRng } from '../engine/rng';
import { adviceFrom } from '../coach/advise';
import { sameAction } from '../coach/review';
import { infoSet } from '../knowledge/infoset';
import { decide } from '../strategy/decide';
import { type DecisionRecord, HUMAN_SEAT, type Match, dealSeed, hashInts } from './match';

export function isHumanTurn(m: Match): boolean {
  return pendingActor(m.current) === HUMAN_SEAT;
}

/** 'done' / 'redeal' when the deal is over and the UI must call `nextDeal`; null while play continues. */
export function isDealOver(m: Match): 'done' | 'redeal' | null {
  const p = m.current.phase;
  return p === 'done' || p === 'redeal' ? p : null;
}

/** A computer seat is the pending actor: the UI should call `stepComputer` (after its delay). */
export function needsComputer(m: Match): boolean {
  const a = pendingActor(m.current);
  return a !== null && a !== HUMAN_SEAT;
}

/** Actions applied so far in this deal, derived from the state (so it survives a reload). */
function actionCount(s: GameState): number {
  return (
    s.bids.length +
    (s.ecart.length > 0 ? 1 : 0) +
    (s.tricks.length > 0 ? 1 : 0) + // chelem announcement
    s.poigneeDecided.filter(Boolean).length +
    s.tricks.reduce((n, t) => n + t.cards.length, 0)
  );
}

/** Reproducible rng for one computer decision: no live RNG object ever needs serializing. */
function computerRng(m: Match, seat: number): () => number {
  return makeRng(hashInts(m.seed, m.deals.length, m.redeals, actionCount(m.current), seat));
}

/** Applies the human's action (IllegalAction propagates), snapshotting the state before it. */
export function humanAct(m: Match, a: Action): Match {
  if (a.seat !== HUMAN_SEAT) throw new IllegalAction("Ce n'est pas votre place.");
  const next = apply(m.current, a); // validates before anything is recorded
  // The coach's view at that moment, silently.
  const info = infoSet(m.current, HUMAN_SEAT);
  const d = decide(info);
  const coach = adviceFrom(info, d);
  const score = (x: Action) => d.ranked.find((r) => sameAction(r.action, x))?.score;
  const s = m.current;
  const record: DecisionRecord = {
    dealIndex: m.deals.length,
    phase: s.phase,
    humanAction: a,
    coachAction: coach.recommended,
    coachReasons: coach.why,
    undone: false,
    coachScore: score(coach.recommended),
    humanScore: score(a),
    dealSeed: s.seed,
    ...(s.phase === 'play' ? { trickNo: s.tricks.length } : {}),
  };
  return { ...m, current: next, snapshots: [...m.snapshots, s], decisions: [...m.decisions, record] };
}

/** Exactly one computer action if a computer seat is pending, else `m` unchanged. */
export function stepComputer(m: Match): Match {
  const seat = pendingActor(m.current);
  if (seat === null || seat === HUMAN_SEAT) return m;
  const { action } = decide(infoSet(m.current, seat), { rng: computerRng(m, seat) });
  return { ...m, current: apply(m.current, action) };
}

/** Back to the state just before the human's last action; unchanged when there is nothing to undo. */
export function undo(m: Match): Match {
  if (m.snapshots.length === 0) return m;
  const snapshots = m.snapshots.slice(0, -1);
  const current = m.snapshots[m.snapshots.length - 1];
  const i = m.decisions.map((d) => !d.undone).lastIndexOf(true);
  const decisions = m.decisions.map((d, k) => (k === i ? { ...d, undone: true } : d));
  return { ...m, current, snapshots, decisions };
}

/** The decisions of the deal now in `m.current` (the review only ever reads the current deal's). */
function ownDecisions(m: Match): DecisionRecord[] {
  return m.decisions.filter((d) => d.dealIndex === m.deals.length && (d.dealSeed === undefined || d.dealSeed === m.current.seed));
}

/**
 * Leaves a finished ('done') or cancelled ('redeal') deal. Done: records it, adds its deltas to the
 * totals, deals on with the next dealer. Redeal: new seed, same dealer, nothing recorded.
 * Only the new deal's decisions are kept, so the saved match stays small however long it runs.
 * Unchanged in any other phase. The new deal can itself be a petit-sec 'redeal' (see `redealReason`
 * on the state): callers must loop on `isDealOver` and call `nextDeal` again until it returns null.
 */
export function nextDeal(m: Match): Match {
  const s = m.current;
  if (s.phase === 'redeal') {
    const redeals = m.redeals + 1;
    const next = { ...m, redeals, current: newDeal(dealSeed(m.seed, m.deals.length, redeals), s.dealer), snapshots: [] };
    return { ...next, decisions: ownDecisions(next) };
  }
  if (s.phase !== 'done' || !s.score || s.contract === null || s.taker === null) return m;
  const deltas = [...s.score.deltas];
  const deals = [...m.deals, { seed: s.seed, dealer: s.dealer, contract: s.contract, taker: s.taker, deltas }];
  const next = {
    ...m,
    deals,
    totals: m.totals.map((t, i) => t + deltas[i]),
    current: newDeal(dealSeed(m.seed, deals.length, 0), (s.dealer + 1) % 4),
    snapshots: [],
    redeals: 0,
  };
  return { ...next, decisions: ownDecisions(next) };
}
