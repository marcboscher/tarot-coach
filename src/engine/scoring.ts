import { type CardId, isOudler, points } from './cards';
import { POIGNEE, type PoigneeSize } from './poignee';
import type { Side } from './trick';
import type { RuleId } from '../rules/rulebook';

export type Contract = 'prise' | 'garde' | 'garde_sans' | 'garde_contre';

export const MULT: Record<Contract, number> = { prise: 1, garde: 2, garde_sans: 4, garde_contre: 6 };
export const NEEDED = [56, 51, 41, 36] as const;

const LABELS: Record<Contract, string> = {
  prise: 'Petite',
  garde: 'Garde',
  garde_sans: 'Garde Sans',
  garde_contre: 'Garde Contre',
};

export function contractLabel(c: Contract): string {
  return LABELS[c];
}

export interface ScoreInput {
  contract: Contract;
  taker: number;
  takerPile: CardId[];
  /** Taker side's ± adjustment from collectPiles (Excuse exchange). */
  excuseAdjust: number;
  petitAuBout: Side | null;
  poignees: { seat: number; size: PoigneeSize }[];
  chelem: { announced: boolean; madeBy: Side | null };
}

export interface ScoreLine {
  label: string;
  /** Taker's perspective, per defender. */
  value: number;
  rule: RuleId;
}

export interface DealScore {
  takerPoints: number;
  oudlers: number;
  needed: number;
  diff: number;
  won: boolean;
  mult: number;
  lines: ScoreLine[];
  perDefender: number;
  deltas: [number, number, number, number];
}

export function scoreDeal(input: ScoreInput): DealScore {
  const { contract, taker, takerPile, excuseAdjust, petitAuBout, poignees, chelem } = input;
  const mult = MULT[contract];
  const oudlers = takerPile.filter(isOudler).length;
  const needed = NEEDED[oudlers];
  const takerPoints = takerPile.reduce((s, c) => s + points(c), 0) + excuseAdjust;
  const diff = Math.abs(takerPoints - needed);
  const won = takerPoints >= needed;
  const sign = won ? 1 : -1;

  const lines: ScoreLine[] = [
    {
      label: `Contrat ${contractLabel(contract)} ${won ? 'réussi' : 'chuté'} de ${diff} : (25 + ${diff}) × ${mult}`,
      value: sign * (25 + diff) * mult,
      rule: 'regle.contrat-rempli',
    },
  ];
  if (petitAuBout) {
    const taken = petitAuBout === 'taker';
    lines.push({
      label: `Petit au bout (${taken ? 'preneur' : 'défense'})`,
      value: (taken ? 10 : -10) * mult,
      rule: 'regle.petit-au-bout',
    });
  }
  for (const p of poignees) {
    lines.push({ label: `Poignée ${p.size}`, value: sign * POIGNEE[p.size].bonus, rule: 'regle.poignee' });
  }
  if (chelem.madeBy === 'taker') {
    lines.push({
      label: chelem.announced ? 'Grand Chelem annoncé et réussi' : 'Grand Chelem non annoncé réussi',
      value: chelem.announced ? 400 : 200,
      rule: 'regle.chelem',
    });
  } else {
    // Separate clauses (KB 1.8 / 8.7): announced-not-made and defence-made both apply, independently.
    if (chelem.announced) lines.push({ label: 'Chelem annoncé non réalisé', value: -200, rule: 'regle.chelem' });
    if (chelem.madeBy === 'defense') lines.push({ label: 'Chelem réalisé par la défense', value: -200, rule: 'regle.chelem' });
  }

  const perDefender = lines.reduce((s, l) => s + l.value, 0);
  const deltas = [0, 0, 0, 0].map((_, seat) => (seat === taker ? 3 * perDefender : -perDefender)) as DealScore['deltas'];
  return { takerPoints, oudlers, needed, diff, won, mult, lines, perDefender, deltas };
}
