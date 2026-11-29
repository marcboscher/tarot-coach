import { type CardId, type Suit, SUIT_NAMES, SUIT_SYMBOL, isOudler, isTrump, points, rankOf, suitOf } from '../engine/cards';
import type { Action } from '../engine/game';
import { NEEDED } from '../engine/scoring';
import { ledSuit } from '../engine/legality';
import { LAST_TRICK } from '../engine/trick';
import { type Inferences, chelemInProgress, infer } from '../knowledge/inference';
import type { InfoSet } from '../knowledge/infoset';
import { bidAdvice } from '../strategy/bidding';
import { type Decision, type RankedAction, decide } from '../strategy/decide';
import { frList, withArticle } from '../strategy/fr';
import type { Reason } from '../strategy/types';
import { SEAT_NAMES } from '../engine/seats';

// The "Conseil" button: what to do now, why, and what the coach is keeping track of.
// Reads the coached seat's InfoSet only.

export interface Advice {
  recommended: Action;
  /** Up to 3 reasons supporting the recommendation (or, for a declined chelem/poignée, why not declare). */
  why: Reason[];
  /** Public facts the coach is tracking (French, at most 5 lines). */
  tracking: string[];
  /** A close second choice and why it is a little worse. */
  alternative?: { action: Action; whyWorse: string };
}

/** A card option whose score is within this many points of the best is worth mentioning. */
const ALT_GAP = 15;
const MAX_TRACKING = 6;
const BIG_TRUMP = 18;

export function advise(info: InfoSet): Advice {
  return adviceFrom(info, decide(info)); // no rng: the best option, deterministically
}

/** The advice for an rng-free `decide(info)` already computed (the controller also needs its scores). */
export function adviceFrom(info: InfoSet, d: Decision): Advice {
  return { recommended: d.action, why: why(d.action, d.summary, d.ranked), tracking: tracking(info), alternative: alternative(info, d.action, d.ranked) };
}

const neutral = (text: string): Reason => ({ id: 'NEUTRE', text, weight: 0, confidence: 'own' });

/**
 * Only reasons that support the recommendation. Declining a chelem or a poignée is explained by the
 * reasons against declaring (kept as they are). With nothing positive left, a neutral line that is true.
 */
function why(chosen: Action, summary: Reason[], ranked: RankedAction[]): Reason[] {
  const declines = (chosen.type === 'chelem' && !chosen.announce) || (chosen.type === 'poignee' && chosen.cards === null);
  if (declines) return summary;
  if (chosen.type === 'play' && ranked.length === 1) return [neutral('Seule carte jouable.')];
  const positive = summary.filter((r) => r.weight > 0);
  if (positive.length > 0) return positive;
  if (chosen.type !== 'play') return [neutral('Les autres options sont moins bonnes ici.')];
  const best = ranked.find((r) => same(r.action, chosen))!;
  const others = ranked.filter((r) => r !== best);
  if (others.every((r) => r.score === best.score)) return [neutral('Aucune carte ne se détache ici : celle-ci en vaut une autre.')];
  return [neutral("Rien de particulier pour cette carte, mais les autres ont plus d'inconvénients ici.")];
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


/**
 * Public facts from the InfoSet: trumps, kings, oudlers, voids, points. Empty before a taker is known.
 * `seatName` names the other seats (default: the names given in the settings).
 */
export function tracking(info: InfoSet, seatName: (seat: number) => string = (seat) => SEAT_NAMES[seat]): string[] {
  if (info.taker === null) return [];
  const inf = infer(info);
  const chienUnseen = info.contract === 'garde_sans' || info.contract === 'garde_contre';
  const lines = [trumpLine(inf, chienUnseen), kingLine(inf, chienUnseen), oudlerLine(inf)];
  if (info.phase === 'play') lines.push(suitsLine(info));
  const voids = voidLine(info, inf, seatName);
  if (voids) lines.push(voids);
  if (info.phase === 'play') lines.push(pointsLine(info, inf));
  return lines.slice(0, MAX_TRACKING);
}

function trumpLine(inf: Inferences, chienUnseen: boolean): string {
  const n = inf.trumpsOut;
  const big = inf.unseen.filter((c) => isTrump(c) && (rankOf(c) >= BIG_TRUMP || c === 'T01')).sort((a, b) => rankOf(b) - rankOf(a));
  const names = big.map((c) => (c === 'T01' ? 'le Petit' : `le ${rankOf(c)}`));
  // Garde Sans / Contre: any of them may be in the unseen chien.
  const dont = names.length > 0 ? `, dont ${chienUnseen ? 'peut-être ' : ''}${frList(names)}` : '';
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

/**
 * Which suits have been led (and how many times) and which are still unopened, from the tricks on the table.
 * "Couleurs ouvertes : ♠ Pique (2 fois), ♥ Cœur (1 fois) · pas encore ouvertes : ♦ Carreau, ♣ Trèfle · atout entamé 1 fois"
 */
function suitsLine(info: InfoSet): string {
  const led: Record<Suit | 'T', number> = { S: 0, H: 0, D: 0, C: 0, T: 0 };
  for (const t of info.tricks) {
    const suit = ledSuit(t.cards);
    if (suit) led[suit] += 1;
  }
  const order: Suit[] = ['S', 'H', 'D', 'C'];
  const name = (x: Suit) => `${SUIT_SYMBOL[x]} ${SUIT_NAMES[x]}`;
  const opened = order.filter((x) => led[x] > 0).map((x) => `${name(x)} (${led[x]} fois)`);
  const closed = order.filter((x) => led[x] === 0).map(name);
  const parts = [`Couleurs ouvertes : ${opened.length > 0 ? opened.join(', ') : 'aucune'}`];
  if (closed.length > 0) parts.push(`pas encore ouvertes : ${closed.join(', ')}`);
  if (led.T > 0) parts.push(`atout entamé ${led.T} fois`);
  return parts.join(' · ');
}

function oudlerName(c: CardId): string {
  return c === 'EX' ? "l'Excuse" : c === 'T01' ? 'le Petit' : 'le 21';
}

/** "Est n'a plus de Pique ni d'atout ; Ouest n'a plus de Cœur." */
function voidLine(info: InfoSet, inf: Inferences, seatName: (seat: number) => string): string | null {
  const parts: string[] = [];
  for (const seat of [1, 2, 3, 0]) {
    if (seat === info.seat) continue;
    const v = inf.voids[seat];
    if (!v || v.size === 0) continue;
    const suits = (['S', 'H', 'D', 'C'] as Suit[]).filter((s) => v.has(s)).map((s) => SUIT_NAMES[s]);
    const items = [...suits.map((s) => `de ${s}`), ...(v.has('T') ? ["d'atout"] : [])];
    parts.push(seat === 0 ? `Vous n'avez plus ${items.join(' ni ')}` : `${seatName(seat)} n'a plus ${items.join(' ni ')}`);
  }
  return parts.length > 0 ? `${parts.join(' ; ')}.` : null;
}

/**
 * Points won so far, and the taker's target from the oudlers sure to end in his pile ("au plus" while the fate of
 * some oudler is still open).
 */
function pointsLine(info: InfoSet, inf: Inferences): string {
  const { taker, defense } = inf.pointsWon;
  const { sure, decided } = takerOudlers(info, inf);
  const target = NEEDED[sure];
  const who = info.seat === info.taker ? 'vous visez' : 'le preneur vise';
  const count = sure === 0 ? "aucun oudler assuré pour l'instant" : `${sure} oudler${sure > 1 ? 's' : ''} assuré${sure > 1 ? 's' : ''}`;
  return `Points dans les plis : preneur ${fmt(taker)}${besideTaker(info)}, défense ${fmt(defense)}${besideDefense(info)} ; ${who} ${decided ? '' : 'au plus '}${target} (${count}).`;
}

/** What the taker's camp gets besides his tricks: his écart (its points, for the taker himself) or the Garde Sans chien. */
function besideTaker(info: InfoSet): string {
  if (info.contract === 'garde_sans') return ' + le chien';
  if (info.contract === 'garde_contre') return '';
  if (info.seat === info.taker) return ` + écart ${fmt(info.myEcart.reduce((sum, c) => sum + points(c), 0))}`;
  return ' + son écart';
}

function besideDefense(info: InfoSet): string {
  return info.contract === 'garde_contre' ? ' + le chien' : '';
}

/**
 * Oudlers sure to end in the taker's pile: those already in his tricks, plus the 21 known to be in his hand (my own
 * hand when I am the taker; a seen chien or a poignée otherwise) — it cannot be captured. The Petit counts only once
 * won, the Excuse only once played (kept to the last trick, it goes to that trick's winner). `decided`: the final
 * side of all three oudlers is known.
 */
function takerOudlers(info: InfoSet, inf: Inferences): { sure: number; decided: boolean } {
  let sure = 0;
  let known = 0;
  info.tricks.forEach((t, i) => {
    if (t.winner === null) return;
    for (const p of t.cards) {
      if (!isOudler(p.card)) continue;
      // The Excuse stays with its owner, except on the last trick where it goes to the winner (unless a chelem is under way).
      const owner = p.card === 'EX' && (i < LAST_TRICK || chelemInProgress(info, t.cards));
      const side = owner ? p.seat : t.winner;
      known++;
      if (side === info.taker) sure++;
    }
  });
  if (!inf.played.has('T21')) {
    const holder = info.hand.includes('T21') ? info.seat : inf.knownHolders['T21'];
    if (holder !== undefined) {
      known++;
      if (holder === info.taker) sure++;
    }
  }
  return { sure, decided: known === 3 };
}

function fmt(n: number): string {
  return String(n).replace('.', ',');
}
