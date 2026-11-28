import { availablePoignees, defaultPoigneeSelection } from '../engine/poignee';
import type { Action } from '../engine/game';
import type { InfoSet } from '../knowledge/infoset';
import { chelemAdvice, poigneeAdvice } from './announce';
import { type Verdict, bidAdvice } from './bidding';
import { suggestEcart } from './ecartAdvice';
import './heuristics/all';
import { rankPlays } from './play';
import type { Reason } from './types';

export interface RankedAction {
  action: Action;
  score: number;
  reasons: Reason[];
}

export interface Decision {
  action: Action;
  /** Every option considered, best first; the coach's details view reads it. */
  ranked: RankedAction[];
  /** Up to 3 reasons supporting the chosen action (positive weight, highest first). */
  summary: Reason[];
}

export interface DecideOpts {
  /** With an rng, picks uniformly among options within the noise band; without, the best (deterministic). */
  rng?: () => number;
  /** Band below the best score, relative to max(1, |best|). Default 0.05. */
  noise?: number;
}

const DEFAULT_NOISE = 0.05;
const VERDICT_RANK: Record<Verdict, number> = { recommandé: 3, limite: 2, déconseillé: 1, impossible: 0 };

/**
 * The single decision entry point for computer players and the coach: bid, écart, chelem,
 * poignée or card, read from the InfoSet only.
 * Call it only for the pending actor (`pendingActor(state)`): the InfoSet does not say whose turn it is.
 */
export function decide(info: InfoSet, opts: DecideOpts = {}): Decision {
  const { ranked, candidates = ranked } = rankOptions(info);
  if (candidates.length === 0) throw new Error(`decide: aucune action possible (phase ${info.phase})`);
  const chosen = choose(candidates, opts);
  return { action: chosen.action, ranked, summary: summarize(chosen.reasons) };
}

/** `candidates` (default: all of `ranked`) are the options that may be chosen. */
function rankOptions(info: InfoSet): { ranked: RankedAction[]; candidates?: RankedAction[] } {
  const seat = info.seat;
  switch (info.phase) {
    case 'bidding': {
      const advice = bidAdvice(info);
      const rows = advice.options.map((o) => ({
        verdict: o.verdict,
        row: {
          action: { type: 'bid', seat, bid: o.bid } as Action,
          // The recommended bid always ranks first, even when a lower bid has a better verdict ('limite' Garde
          // reached through BID-02 vs a 'recommandé' Prise): decide() and bidAdvice() must agree.
          score: VERDICT_RANK[o.verdict] + (o.bid === advice.recommended ? 1.5 : 0),
          reasons: o.reasons,
        },
      }));
      // Bids at or below the current highest stay in `ranked` (explained) but are never chosen.
      return {
        ranked: sortDesc(rows.map((r) => r.row)),
        candidates: rows.filter((r) => r.verdict !== 'impossible').map((r) => r.row),
      };
    }
    case 'ecart': {
      if (info.contract !== 'prise' && info.contract !== 'garde') throw new Error(`decide: pas d'écart en ${info.contract}`);
      const { cards, reasons } = suggestEcart(info.hand, info.contract);
      return { ranked: [{ action: { type: 'ecart', seat, cards }, score: 1, reasons }] };
    }
    case 'announce': {
      const { announce, reasons } = chelemAdvice(info);
      return {
        ranked: [
          { action: { type: 'chelem', seat, announce }, score: 1, reasons },
          { action: { type: 'chelem', seat, announce: !announce }, score: 0, reasons: [] },
        ],
      };
    }
    case 'play': {
      if (info.poigneePending && availablePoignees(info.hand).length > 0) return { ranked: poigneeOptions(info) };
      return { ranked: rankPlays(info).map(({ card, score, reasons }) => ({ action: { type: 'play', seat, card }, score, reasons })) };
    }
    default:
      throw new Error(`decide: aucune décision en phase ${info.phase}`);
  }
}

function poigneeOptions(info: InfoSet): RankedAction[] {
  const seat = info.seat;
  const advice = poigneeAdvice(info);
  const decline: Action = { type: 'poignee', seat, cards: null };
  if (advice.declare) {
    if (!advice.cards) throw new Error('decide: poignée conseillée sans cartes');
    return [
      { action: { type: 'poignee', seat, cards: advice.cards }, score: 1, reasons: advice.reasons },
      { action: decline, score: 0, reasons: [] },
    ];
  }
  const sizes = availablePoignees(info.hand);
  const largest = sizes[sizes.length - 1];
  return [
    { action: decline, score: 1, reasons: advice.reasons },
    { action: { type: 'poignee', seat, cards: defaultPoigneeSelection(info.hand, largest) }, score: 0, reasons: [] },
  ];
}

function sortDesc(rows: RankedAction[]): RankedAction[] {
  return [...rows].sort((a, b) => b.score - a.score);
}

/** Best option; with an rng, a uniform pick among those within the noise band of the best. */
function choose(candidates: RankedAction[], opts: DecideOpts): RankedAction {
  const best = candidates.reduce((m, r) => (r.score > m.score ? r : m), candidates[0]);
  if (!opts.rng) return best;
  const band = (opts.noise ?? DEFAULT_NOISE) * Math.max(1, Math.abs(best.score));
  const near = candidates.filter((r) => r.score >= best.score - band);
  return near[Math.min(near.length - 1, Math.floor(opts.rng() * near.length))];
}

/** Up to 3 positive reasons, highest first; if none is positive, the strongest reason by |weight|. */
function summarize(reasons: Reason[]): Reason[] {
  const positive = reasons.filter((r) => r.weight > 0).sort((a, b) => b.weight - a.weight);
  if (positive.length > 0) return positive.slice(0, 3);
  const top = [...reasons].sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight))[0];
  return top ? [top] : [];
}
