import type { Match } from '../app/match';
import type { Bid, GameState, Phase } from '../engine/game';
import { contractLabel } from '../engine/scoring';
import type { Advice } from './advise';

// "Signaler ce conseil": a plain-text block with what is needed to replay the decision
// (no personal information), for the owner to paste into an issue.

declare const __APP_VERSION__: string | undefined;

export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';

const SEAT = ['V', 'E', 'N', 'O'] as const; // Vous, Est, Nord, Ouest

const PHASE: Record<Phase, string> = {
  bidding: 'enchères',
  ecart: 'écart',
  announce: 'annonce du chelem',
  play: 'jeu de la carte',
  done: 'donne terminée',
  redeal: 'donne annulée',
};

const bidText = (b: Bid): string => (b === 'passe' ? 'Passe' : contractLabel(b));

/** Where the decision sits in the match; defaults to the current deal slot. */
export interface ReportAt {
  dealIndex: number;
  redeals: number;
}

/** `state` is the state the advice was given for (the human is to act there). */
export function reportText(m: Match, state: GameState, advice: Advice, at: ReportAt = { dealIndex: m.deals.length, redeals: m.redeals }): string {
  const lines = [
    'Tarot Coach — signalement de conseil',
    `Version : ${APP_VERSION}`,
    `Graine de la partie : ${m.seed}`,
    `Donne : ${at.dealIndex + 1} (graine ${state.seed}, redonnes ${at.redeals})`,
    `Donneur : ${SEAT[state.dealer]}`,
    `Phase : ${PHASE[state.phase]}`,
    `Coups : ${actions(state) || '(aucun)'}`,
    `Main : ${state.hands[0].join(' ')}`,
    `Conseil : ${actionCode(advice.recommended)}`,
    'Raisons :',
    ...advice.why.map((r) => `- ${r.id} : ${r.text}`),
  ];
  return lines.join('\n');
}

function actionCode(a: Advice['recommended']): string {
  switch (a.type) {
    case 'play':
      return a.card;
    case 'bid':
      return bidText(a.bid);
    case 'ecart':
      return `écart ${a.cards.join(' ')}`;
    case 'chelem':
      return a.announce ? 'chelem' : 'pas de chelem';
    case 'poignee':
      return a.cards ? `poignée ${a.cards.join(' ')}` : 'pas de poignée';
  }
}

/** Compact notation: "E:Passe, N:Garde … | écart … | P1 E:S05 N:S07 …". */
function actions(s: GameState): string {
  const parts: string[] = [];
  if (s.bids.length > 0) parts.push(s.bids.map((b) => `${SEAT[b.seat]}:${bidText(b.bid)}`).join(', '));
  if (s.ecart.length > 0) parts.push(s.taker === 0 ? `écart ${s.ecart.join(' ')}` : 'écart fait');
  if (s.tricks.length > 0) parts.push(s.chelemAnnounced ? 'chelem annoncé' : 'pas de chelem');
  for (const p of s.poignees) parts.push(`poignée ${SEAT[p.seat]}:${p.cards.join(' ')}`);
  s.tricks.forEach((t, i) => {
    if (t.cards.length > 0) parts.push(`P${i + 1} ${t.cards.map((p) => `${SEAT[p.seat]}:${p.card}`).join(' ')}`);
  });
  return parts.join(' | ');
}
