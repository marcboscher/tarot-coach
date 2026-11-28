import type { Match } from '../app/match';
import type { GameState } from '../engine/game';
import type { Advice } from './advise';

// "Signaler ce conseil": a plain-text block with what is needed to replay the decision
// (no personal information), for the owner to paste into an issue.

declare const __APP_VERSION__: string | undefined;

export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';

const SEAT = ['V', 'E', 'N', 'O'] as const; // Vous, Est, Nord, Ouest

/** `state` is the state the advice was given for (the human is to act there). */
export function reportText(m: Match, state: GameState, advice: Advice): string {
  const lines = [
    'Tarot Coach — signalement de conseil',
    `Version : ${APP_VERSION}`,
    `Graine de la partie : ${m.seed}`,
    `Donne : ${m.deals.length + 1} (graine ${state.seed}, redonnes ${m.redeals})`,
    `Donneur : ${SEAT[state.dealer]}`,
    `Phase : ${state.phase}`,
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
      return a.bid;
    case 'ecart':
      return `écart ${a.cards.join(' ')}`;
    case 'chelem':
      return a.announce ? 'chelem' : 'pas de chelem';
    case 'poignee':
      return a.cards ? `poignée ${a.cards.join(' ')}` : 'pas de poignée';
  }
}

/** Compact notation: "E:passe N:garde … | écart … | P1 E:S05 N:S07 …". */
function actions(s: GameState): string {
  const parts: string[] = [];
  if (s.bids.length > 0) parts.push(s.bids.map((b) => `${SEAT[b.seat]}:${b.bid}`).join(' '));
  if (s.ecart.length > 0) parts.push(s.taker === 0 ? `écart ${s.ecart.join(' ')}` : 'écart fait');
  if (s.tricks.length > 0) parts.push(s.chelemAnnounced ? 'chelem annoncé' : 'pas de chelem');
  for (const p of s.poignees) parts.push(`poignée ${SEAT[p.seat]}:${p.cards.join(' ')}`);
  s.tricks.forEach((t, i) => {
    if (t.cards.length > 0) parts.push(`P${i + 1} ${t.cards.map((p) => `${SEAT[p.seat]}:${p.card}`).join(' ')}`);
  });
  return parts.join(' | ');
}
