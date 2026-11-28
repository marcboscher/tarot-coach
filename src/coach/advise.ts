import { type CardId, type Suit, isOudler, isTrump, rankOf, suitOf } from '../engine/cards';
import type { Action } from '../engine/game';
import { type Inferences, infer } from '../knowledge/inference';
import type { InfoSet } from '../knowledge/infoset';
import { bidAdvice } from '../strategy/bidding';
import { type RankedAction, decide } from '../strategy/decide';
import { frList, withArticle } from '../strategy/fr';
import { SUIT_NAMES } from '../strategy/handEval';
import type { Reason } from '../strategy/types';
import { SEAT_NAMES } from '../ui/format';

// The "Conseil" button: what to do now, why, and what the coach is keeping track of.
// Reads the coached seat's InfoSet only.

export interface Advice {
  recommended: Action;
  /** Up to 3 reasons supporting the recommendation. */
  why: Reason[];
  /** Public facts the coach is tracking (French, at most 5 lines). */
  tracking: string[];
  /** A close second choice and why it is a little worse. */
  alternative?: { action: Action; whyWorse: string };
}

/** A card option whose score is within this many points of the best is worth mentioning. */
const ALT_GAP = 15;
const MAX_TRACKING = 5;
const BIG_TRUMP = 18;

export function advise(info: InfoSet): Advice {
  const d = decide(info); // no rng: the best option, deterministically
  return { recommended: d.action, why: d.summary, tracking: tracking(info), alternative: alternative(info, d.action, d.ranked) };
}

function same(a: Action, b: Action): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function alternative(info: InfoSet, chosen: Action, ranked: RankedAction[]): Advice['alternative'] {
  const best = ranked.find((r) => same(r.action, chosen));
  if (!best) return undefined;
  if (chosen.type === 'bid') {
    // A bid that is also reasonable (recommandé or limite).
    const ok = new Set(bidAdvice(info).options.filter((o) => o.verdict === 'recommandé' || o.verdict === 'limite').map((o) => o.bid));
    const alt = ranked.find((r) => r.action.type === 'bid' && !same(r.action, chosen) && ok.has(r.action.bid));
    if (!alt) return undefined;
    return { action: alt.action, whyWorse: worse(alt) ?? 'Défendable aussi, mais un peu moins sûr que la recommandation.' };
  }
  if (chosen.type !== 'play') return undefined; // écart, chelem, poignée: a single considered choice
  const alt = ranked.find((r) => !same(r.action, chosen));
  if (!alt || best.score - alt.score > ALT_GAP) return undefined;
  return { action: alt.action, whyWorse: worse(alt) ?? `Jouable aussi, mais un peu moins bon : ${withArticle(chosen.card)} a de meilleurs arguments.` };
}

/** The strongest reason against an option, if any. */
function worse(r: RankedAction): string | null {
  const neg = r.reasons.filter((x) => x.weight < 0).sort((a, b) => a.weight - b.weight)[0];
  return neg ? neg.text : null;
}

const SUIT_SYMBOL: Record<Suit, string> = { S: '♠', H: '♥', D: '♦', C: '♣' };
const NEEDED = [56, 51, 41, 36];

/** Public facts from the InfoSet: trumps, kings, oudlers, voids, points. Empty before a taker is known. */
export function tracking(info: InfoSet): string[] {
  if (info.taker === null) return [];
  const inf = infer(info);
  const chienUnseen = info.contract === 'garde_sans' || info.contract === 'garde_contre';
  const lines = [trumpLine(inf, chienUnseen), kingLine(inf, chienUnseen), oudlerLine(inf)];
  const voids = voidLine(info, inf);
  if (voids) lines.push(voids);
  if (info.phase === 'play') lines.push(pointsLine(info, inf));
  return lines.slice(0, MAX_TRACKING);
}

function trumpLine(inf: Inferences, chienUnseen: boolean): string {
  const n = inf.trumpsOut;
  const big = inf.unseen.filter((c) => isTrump(c) && (rankOf(c) >= BIG_TRUMP || c === 'T01')).sort((a, b) => rankOf(b) - rankOf(a));
  const names = big.map((c) => (c === 'T01' ? 'le Petit' : `le ${rankOf(c)}`));
  const dont = names.length > 0 ? `, dont ${frList(names)}` : '';
  if (chienUnseen) return `Atouts restants chez les autres : au plus ${n}${dont} (d'autres sont peut-être au chien)`;
  return `Atouts restants chez les autres : ${n}${dont}`;
}

function kingLine(inf: Inferences, chienUnseen: boolean): string {
  const fallen = [...inf.played].filter((c) => !isTrump(c) && c !== 'EX' && rankOf(c) === 14);
  const sym = (cs: CardId[]) => cs.map((c) => SUIT_SYMBOL[suitOf(c) as Suit]).join(' ');
  const out = inf.kingsOut.length > 0 ? ` · encore chez les autres${chienUnseen ? ' ou au chien' : ''} : ${sym(inf.kingsOut)}` : '';
  return `Rois tombés : ${fallen.length > 0 ? sym(fallen) : 'aucun'}${out}`;
}

function oudlerLine(inf: Inferences): string {
  const fallen = [...inf.played].filter(isOudler).map(oudlerName);
  return `Oudlers tombés : ${fallen.length > 0 ? frList(fallen) : 'aucun'}`;
}

function oudlerName(c: CardId): string {
  return c === 'EX' ? "l'Excuse" : c === 'T01' ? 'le Petit' : 'le 21';
}

/** "Est n'a plus de Pique ni d'atout ; Ouest n'a plus de Cœur." */
function voidLine(info: InfoSet, inf: Inferences): string | null {
  const parts: string[] = [];
  for (const seat of [1, 2, 3, 0]) {
    if (seat === info.seat) continue;
    const v = inf.voids[seat];
    if (!v || v.size === 0) continue;
    const suits = (['S', 'H', 'D', 'C'] as Suit[]).filter((s) => v.has(s)).map((s) => SUIT_NAMES[s]);
    const items = [...suits.map((s) => `de ${s}`), ...(v.has('T') ? ["d'atout"] : [])];
    parts.push(`${SEAT_NAMES[seat]} n'a plus ${items.join(' ni ')}`);
  }
  return parts.length > 0 ? `${parts.join(' ; ')}.` : null;
}

/** Points won so far, and the taker's target from the oudlers already in his tricks ("environ" while some are still out). */
function pointsLine(info: InfoSet, inf: Inferences): string {
  const { taker, defense } = inf.pointsWon;
  const oudlers = takerOudlers(info);
  const decided = ['EX', 'T01', 'T21'].filter((c) => inf.played.has(c)).length === 3;
  const target = NEEDED[oudlers];
  const who = info.seat === info.taker ? 'vous visez' : 'le preneur vise';
  const count = oudlers === 0 ? "aucun oudler pris pour l'instant" : `${oudlers} oudler${oudlers > 1 ? 's' : ''} pris pour l'instant`;
  return `Points dans les plis : preneur ${fmt(taker)}, défense ${fmt(defense)} ; ${who} ${decided ? '' : 'environ '}${target} (${count}).`;
}

/** Oudlers already in the taker's tricks (the Excuse stays with the side that played it, except on the last trick). */
function takerOudlers(info: InfoSet): number {
  let n = 0;
  info.tricks.forEach((t, i) => {
    if (t.winner === null) return;
    for (const p of t.cards) {
      if (!isOudler(p.card)) continue;
      const side = p.card === 'EX' && i < 17 ? p.seat : t.winner;
      if (side === info.taker) n++;
    }
  });
  return n;
}

function fmt(n: number): string {
  return String(n).replace('.', ',');
}
