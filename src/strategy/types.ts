import type { RuleId } from '../rules/rulebook';

/** One explained piece of advice, tied to a knowledge-base heuristic. */
export interface Reason {
  /** KB heuristic id, e.g. 'BID-03' or 'MIS-02'. */
  id: string;
  /** French, concrete, about this hand. */
  text: string;
  rule?: RuleId;
  /** Signed influence: > 0 supports the option, < 0 counts against it (−1 = verdict lowered one step), 0 = explanation only. */
  weight: number;
  /** KB tag: default 'sourced'; `[OWN]` → 'own'; `[DISPUTED]` → 'disputed'. */
  confidence: 'sourced' | 'own' | 'disputed';
}
