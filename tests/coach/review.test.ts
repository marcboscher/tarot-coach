import { describe, expect, it } from 'vitest';
import { humanAct, isHumanTurn, nextDeal, stepComputer } from '../../src/app/controller';
import { type DecisionRecord, type Match, newMatch } from '../../src/app/match';
import { APP_VERSION } from '../../src/app/version';
import { reportText } from '../../src/coach/report';
import { NO_DEVIATION, deviates, reviewDeal, reviewLine, sameAction } from '../../src/coach/review';
import { isKing, isTrump, points, suitOf } from '../../src/engine/cards';
import { ledSuit } from '../../src/engine/legality';
import { type Action, poigneePending } from '../../src/engine/game';
import { infoSet } from '../../src/knowledge/infoset';
import { decide } from '../../src/strategy/decide';
import { withArticle } from '../../src/strategy/fr';

/** Plays the current deal to its end; the human plays `choose(m)` (default: the coach's choice). */
function playOut(m: Match, choose: (m: Match) => Action = (x) => decide(infoSet(x.current, 0)).action): Match {
  for (let guard = 0; guard < 600; guard++) {
    const p = m.current.phase;
    if (p === 'done') return m;
    if (p === 'redeal') m = nextDeal(m);
    else m = isHumanTurn(m) ? humanAct(m, choose(m)) : stepComputer(m);
  }
  throw new Error('runaway');
}

/** The human's lowest-scored legal card when it is far below the best, else the coach's choice. */
function worstCard(m: Match): Action {
  const d = decide(infoSet(m.current, 0));
  const last = d.ranked[d.ranked.length - 1];
  const best = d.ranked[0];
  const isPlay = m.current.phase === 'play' && !poigneePending(m.current, 0);
  if (isPlay && best.score - last.score > 0.1 * Math.max(1, Math.abs(best.score))) return last.action;
  return d.action;
}

const play = (card: string): Action => ({ type: 'play', seat: 0, card });

function record(m: Match, over: Partial<DecisionRecord>): DecisionRecord {
  return {
    dealIndex: m.deals.length,
    dealSeed: m.current.seed,
    phase: 'play',
    humanAction: play('S01'),
    coachAction: play('S02'),
    coachReasons: [{ id: 'X-01', text: 'Une raison.', weight: 1, confidence: 'own' }],
    undone: false,
    ...over,
  };
}

describe('sameAction', () => {
  it('compares écarts as sets of cards', () => {
    const a: Action = { type: 'ecart', seat: 0, cards: ['S01', 'H02', 'D03', 'C04', 'S05', 'H06'] };
    const b: Action = { type: 'ecart', seat: 0, cards: ['H06', 'S05', 'C04', 'D03', 'H02', 'S01'] };
    const c: Action = { type: 'ecart', seat: 0, cards: ['H06', 'S05', 'C04', 'D03', 'H02', 'S07'] };
    expect(sameAction(a, b)).toBe(true);
    expect(sameAction(a, c)).toBe(false);
  });

  it('compares poignées by size, bids by bid, plays by card, chelem by boolean', () => {
    const p10a: Action = { type: 'poignee', seat: 0, cards: Array.from({ length: 10 }, (_, i) => `T${String(i + 2).padStart(2, '0')}`) };
    const p10b: Action = { type: 'poignee', seat: 0, cards: Array.from({ length: 10 }, (_, i) => `T${String(i + 5).padStart(2, '0')}`) };
    const none: Action = { type: 'poignee', seat: 0, cards: null };
    expect(sameAction(p10a, p10b)).toBe(true);
    expect(sameAction(p10a, none)).toBe(false);
    expect(sameAction(none, { type: 'poignee', seat: 0, cards: null })).toBe(true);
    expect(sameAction({ type: 'bid', seat: 0, bid: 'garde' }, { type: 'bid', seat: 0, bid: 'garde' })).toBe(true);
    expect(sameAction({ type: 'bid', seat: 0, bid: 'garde' }, { type: 'bid', seat: 0, bid: 'prise' })).toBe(false);
    expect(sameAction(play('S01'), play('S01'))).toBe(true);
    expect(sameAction(play('S01'), play('S02'))).toBe(false);
    expect(sameAction({ type: 'chelem', seat: 0, announce: false }, { type: 'chelem', seat: 0, announce: true })).toBe(false);
  });
});

describe('deviates', () => {
  const m = newMatch(1);
  it('skips a difference within 10% of the best score', () => {
    expect(deviates(record(m, { coachScore: 10, humanScore: 9.5 }))).toBe(false);
    expect(deviates(record(m, { coachScore: 10, humanScore: 8.5 }))).toBe(true);
  });
  it('an écart one card away from the advice is trivial; two cards away is reviewed', () => {
    const advice: Action = { type: 'ecart', seat: 0, cards: ['S01', 'S02', 'S03', 'H01', 'H02', 'H03'] };
    const one: Action = { type: 'ecart', seat: 0, cards: ['S01', 'S02', 'S03', 'H01', 'H02', 'D04'] };
    const two: Action = { type: 'ecart', seat: 0, cards: ['S01', 'S02', 'S03', 'H01', 'C05', 'D04'] };
    expect(deviates(record(m, { phase: 'ecart', humanAction: one, coachAction: advice }))).toBe(false);
    expect(deviates(record(m, { phase: 'ecart', humanAction: two, coachAction: advice }))).toBe(true);
  });

  it('without scores (older saves, écart), differs when the actions differ', () => {
    expect(deviates(record(m, {}))).toBe(true);
    expect(deviates(record(m, { humanAction: play('S02') }))).toBe(false);
  });
});

describe('reviewDeal', () => {
  it('is empty when the human followed every piece of advice', () => {
    const m = playOut(newMatch(77, 3));
    expect(m.decisions.length).toBeGreaterThan(0);
    const r = reviewDeal(m, m.deals.length);
    expect(r.items).toEqual([]);
    expect(r.summary).toBe(NO_DEVIATION);
    expect(NO_DEVIATION).toBe('Aucune décision contraire au conseil. Bien joué !');
  });

  it('lists a deviation with `advised` equal to the recorded coach action', () => {
    for (let seed = 1; seed < 60; seed++) {
      let deviated = false;
      const m = playOut(newMatch(seed, 3), (x) => {
        if (deviated) return decide(infoSet(x.current, 0)).action;
        const a = worstCard(x);
        deviated = a !== decide(infoSet(x.current, 0)).action && !sameAction(a, decide(infoSet(x.current, 0)).action);
        return a;
      });
      if (!deviated) continue;
      const r = reviewDeal(m, m.deals.length);
      const rec = m.decisions.find((d) => !sameAction(d.humanAction, d.coachAction))!;
      expect(r.items).toHaveLength(1);
      expect(r.items[0].advised).toEqual(rec.coachAction);
      expect(r.items[0].played).toEqual(rec.humanAction);
      expect(r.items[0].phase).toBe('play');
      const card = (rec.humanAction as Extract<Action, { type: 'play' }>).card;
      const where = m.current.tricks.findIndex((t) => t.cards.some((p) => p.seat === 0 && p.card === card));
      expect(where).toBeGreaterThanOrEqual(0);
      expect(r.items[0].trickNo).toBe(where + 1); // 1-based: the trick where that card was played
      expect(r.items[0].why).toEqual(rec.coachReasons.slice(0, 2));
      expect(r.summary).not.toBe(NO_DEVIATION);
      return;
    }
    throw new Error('no deviation found');
  });

  it('marks undone decisions and keeps other deals (and cancelled deals) out', () => {
    const m = newMatch(5);
    const ours = record(m, { undone: true });
    const otherDeal = record(m, { dealIndex: 3 });
    const cancelled = record(m, { dealSeed: m.current.seed + 1 });
    const r = reviewDeal({ ...m, decisions: [ours, otherDeal, cancelled] }, m.deals.length);
    expect(r.items).toHaveLength(1);
    expect(r.items[0].undone).toBe(true);
    expect(reviewLine(r.items[0])).toBe(`Vous avez joué ${withArticle('S01')} — le coach conseillait ${withArticle('S02')} (annulé)`);
  });

  it('states a cost only from the finished deal: a valuable card of yours won by the other side', () => {
    for (let seed = 1; seed < 200; seed++) {
      const m = playOut(newMatch(seed, 3));
      const s = m.current;
      if (s.phase !== 'done' || s.taker === null) continue;
      const mine = (seat: number | null) => seat !== null && (seat === s.taker) === (s.taker === 0);
      const t = s.tricks.findIndex((tr) => tr.cards.some((p) => p.seat === 0 && p.card !== 'EX' && points(p.card) >= 4.5) && !mine(tr.winner));
      if (t < 0) continue;
      const card = s.tricks[t].cards.find((p) => p.seat === 0)!.card;
      const lost = record(m, { humanAction: play(card), coachAction: play(card === 'S01' ? 'S02' : 'S01'), trickNo: t + 1 });
      const kept = record(m, { humanAction: play('S03'), coachAction: play('S04'), trickNo: 1 });
      const r = reviewDeal({ ...m, decisions: [lost, kept] }, m.deals.length);
      const byTaker = s.tricks[t].winner === s.taker;
      expect(r.items[0].cost).toMatch(new RegExp(`au pli ${t + 1}$`));
      expect(r.items[0].cost).toMatch(byTaker ? /le preneur/ : /la défense/);
      const trumped = isKing(card) && ledSuit(s.tricks[t].cards) === suitOf(card) && isTrump(s.tricks[t].cards.find((p) => p.seat === s.tricks[t].winner)!.card);
      expect(r.items[0].cost).toMatch(trumped ? /coupé/ : /pris/);
      expect(r.items[1].cost).toBeUndefined();
      return;
    }
    throw new Error('no lost card found');
  });
});

describe('cost wording', () => {
  /** The finished deal of `base` with its first trick replaced (taker = the trick's winner, a computer seat). */
  function withTrick(base: Match, cards: { seat: number; card: string }[], winner: number): Match {
    const s = base.current;
    const tricks = [{ leader: cards[0].seat, cards, winner }, ...s.tricks.slice(1)];
    return { ...base, current: { ...s, taker: winner, tricks } };
  }
  const base = playOut(newMatch(77, 3));
  const costFor = (m: Match) =>
    reviewDeal({ ...m, decisions: [record(m, { humanAction: play('H14'), coachAction: play('H01'), trickNo: 1 })] }, m.deals.length).items[0].cost;

  it('"coupé" when the King\'s suit was led and a trump won (an Excuse lead counts the next card)', () => {
    expect(costFor(withTrick(base, [{ seat: 1, card: 'H05' }, { seat: 2, card: 'H07' }, { seat: 3, card: 'T04' }, { seat: 0, card: 'H14' }], 3))).toBe(
      'Le Roi de Cœur coupé par le preneur au pli 1',
    );
    expect(costFor(withTrick(base, [{ seat: 1, card: 'EX' }, { seat: 2, card: 'H05' }, { seat: 3, card: 'T04' }, { seat: 0, card: 'H14' }], 3))).toMatch(/coupé/);
  });

  it('a King discarded on a trump lead is "pris", not "coupé"', () => {
    const m = withTrick(base, [{ seat: 1, card: 'T04' }, { seat: 2, card: 'C12' }, { seat: 3, card: 'H07' }, { seat: 0, card: 'H14' }], 1);
    expect(costFor(m)).toBe('Le Roi de Cœur pris par le preneur au pli 1');
  });
});

describe('reportText', () => {
  it('contains the match seed, the deal, the hand and the recommended card', () => {
    let m = newMatch(4242, 3);
    while (!(isHumanTurn(m) && m.current.phase === 'play' && !poigneePending(m.current, 0))) {
      m = m.current.phase === 'redeal' ? nextDeal(m) : isHumanTurn(m) ? humanAct(m, decide(infoSet(m.current, 0)).action) : stepComputer(m);
    }
    const d = decide(infoSet(m.current, 0));
    const advice = { recommended: d.action, why: d.summary, tracking: [] };
    const text = reportText(m, m.current, advice);
    if (d.action.type !== 'play') throw new Error('expected a card');
    expect(text).toContain('Graine de la partie : 4242');
    expect(APP_VERSION).toMatch(/^\d+\.\d+(\.\d+( \([0-9a-f]{7}\))?|-dev)$/); // from package.json via the Vite define
    expect(text).toContain(`Version : ${APP_VERSION}`);
    expect(text).toContain(`Donne : ${m.deals.length + 1}`);
    expect(text).toContain(`Conseil : ${d.action.card}`);
    expect(text).toContain('Phase : jeu de la carte');
    expect(text).not.toMatch(/:(passe|garde|prise)\b/); // bids in French labels
    expect(reportText(m, m.current, advice, { dealIndex: 4, redeals: 1 })).toContain(`Donne : 5 (graine ${m.current.seed}, redonnes 1)`);
    expect(text).toContain(m.current.hands[0].join(' '));
    for (const r of d.summary) expect(text).toContain(r.id);
  });
});
