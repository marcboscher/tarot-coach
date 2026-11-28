import type { Bid } from '../engine/game';
import { contractLabel } from '../engine/scoring';
import type { InfoSet } from '../knowledge/infoset';
import { type Verdict, bidAdvice } from '../strategy/bidding';
import type { Reason } from '../strategy/types';
import { BID02_POLICY, CHIEN_TEXT, PASSE_TEXT, stakeText } from './phrases';

// The coach's entry points. Both read only the InfoSet of the coached seat.

export { type HandPlan, handPlan } from '../strategy/plans';
export { type Advice, advise } from './advise';
export { type MoveExplanation, explainMove } from './explain';

export interface GuideAdjustment {
  id: string;
  text: string;
  /** Signed points added to the count. */
  points: number;
}

export interface GuideRow {
  bid: Bid;
  label: string;
  /** 0 for Passe. */
  mult: number;
  verdict: Verdict;
  /** What happens to the chien; empty for Passe. */
  chien: string;
  /** What changes compared with the bid below. */
  vsPrevious: string;
  /** Minimum stake and Petit au bout value; empty for Passe. */
  stake: string;
  /** Scale A count (with the distribution for Garde Sans / Contre). */
  score: number;
  /** `score` plus the listed adjustments (BID-02 excluded: it is a policy, see `policyNote`). */
  counted: number;
  threshold: number;
  adjustments: GuideAdjustment[];
  /** BID-02, when it applies to this row. */
  policyNote: string | null;
  /** The other reasons (BID-01 first), adjustments and the BID-02 policy excluded. */
  reasons: Reason[];
}

export interface BidGuide {
  recommended: Bid;
  rows: GuideRow[];
}

const POINTS_SUFFIX = / \([+−]\d+ points\)\.$/;

/** `bidAdvice` formatted for the bidding guide: one row per bid, Passe first. */
export function bidGuide(info: InfoSet): BidGuide {
  const advice = bidAdvice(info);
  const rows = advice.options.map((o): GuideRow => {
    const isPasse = o.bid === 'passe';
    const policy = o.adjustments.find((r) => r.id === 'BID-02');
    const adjustments = o.adjustments
      .filter((r) => r.id !== 'BID-02')
      .map((r) => ({ id: r.id, text: `${r.text.replace(POINTS_SUFFIX, '')}.`, points: r.weight }));
    return {
      bid: o.bid,
      label: isPasse ? 'Passe' : contractLabel(o.bid as Exclude<Bid, 'passe'>),
      mult: o.mult,
      verdict: o.verdict,
      chien: isPasse ? '' : CHIEN_TEXT[o.bid as Exclude<Bid, 'passe'>],
      vsPrevious: isPasse ? PASSE_TEXT : o.vsPrevious,
      stake: isPasse ? '' : stakeText(o.mult),
      score: o.score,
      counted: o.score + adjustments.reduce((s, a) => s + a.points, 0),
      threshold: o.threshold,
      adjustments,
      policyNote: policy ? BID02_POLICY : null,
      reasons: o.reasons.filter((r) => !o.adjustments.includes(r)),
    };
  });
  return { recommended: advice.recommended, rows };
}
