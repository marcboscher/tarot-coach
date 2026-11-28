import { type CardId, type Suit, isOudler, isTrump, rankOf, suitOf } from '../engine/cards';
import { contractLabel } from '../engine/scoring';
import type { InfoSet } from '../knowledge/infoset';
import { bidAdvice } from './bidding';
import { cardList, frList } from './fr';
import { type HandLine, SUITS, SUIT_NAMES, handPoints, suitLength } from './handEval';
import type { Reason } from './types';

// Hand-level game plan templates, strategy KB §6: T1–T10 for the taker (after the écart),
// D1–D9 for a defender (at first sight, refined once the chien is seen). Each plan is computed
// on `planHand` (hand + own played cards), so it stays the same for the rest of the deal.

export interface HandPlan {
  /** KB §6 template: 'T1'…'T10' or 'D1'…'D9'. Before the auction, the outlook for the advised bid. */
  profile: string;
  title: string;
  /** Scale A count of the plan's hand (see `planHand`), with its breakdown. */
  strength: { points: number; lines: HandLine[] };
  /** 2–4 concrete bullet sentences. */
  plan: string[];
  reasons: Reason[];
}

/** KB §6 features of a hand. */
export interface PlanFeatures {
  /** Trumps, Excuse excluded. */
  T: number;
  big: number;
  O: number;
  hasPetit: boolean;
  hasExcuse: boolean;
  petitSafe: boolean;
  long: number;
  longSuit: Suit | null;
  voids: Suit[];
  singletons: Suit[];
  /** K/Q/C/V points (6/3/2/1, Scale A). */
  honourPts: number;
  kings: Suit[];
  /** Suits held for defence (DEF-06): King with at least one other card, or 5+ cards headed by the Dame. */
  held: Suit[];
  trumps: CardId[];
}

const HONOUR: Record<number, number> = { 14: 6, 13: 3, 12: 2, 11: 1 };
/** Honour points from which a hand counts as rich in honours (two Kings) `[OWN]`. */
const RICH_HONOURS = 12;

export function planFeatures(hand: readonly CardId[]): PlanFeatures {
  const trumps = hand.filter(isTrump).sort((a, b) => rankOf(b) - rankOf(a));
  const T = trumps.length;
  const lengths = SUITS.map((s) => suitLength(hand, s));
  const long = Math.max(...lengths);
  const hasPetit = hand.includes('T01');
  const honourPts = hand.filter((c) => !isTrump(c) && c !== 'EX').reduce((n, c) => n + (HONOUR[rankOf(c)] ?? 0), 0);
  const has = (s: Suit, r: number) => hand.includes(`${s}${String(r).padStart(2, '0')}`);
  return {
    T,
    big: trumps.filter((c) => rankOf(c) >= 16).length,
    O: hand.filter(isOudler).length,
    hasPetit,
    hasExcuse: hand.includes('EX'),
    petitSafe: !hasPetit || T >= 7,
    long,
    longSuit: long > 0 ? SUITS[lengths.indexOf(long)] : null,
    voids: SUITS.filter((_, i) => lengths[i] === 0),
    singletons: SUITS.filter((_, i) => lengths[i] === 1),
    honourPts,
    kings: SUITS.filter((s) => has(s, 14)),
    held: SUITS.filter((s, i) => (has(s, 14) && lengths[i] >= 2) || (has(s, 13) && lengths[i] >= 5)),
    trumps,
  };
}

const suitNames = (suits: readonly Suit[]): string => frList(suits.map((s) => SUIT_NAMES[s]));
const atSuits = (suits: readonly Suit[]): string => `à ${suitNames(suits)}`;
/** "1 autre atout", "3 autres atouts": every word agrees. */
const plural = (n: number, words: string): string => `${n} ${n > 1 ? words.split(' ').map((w) => `${w}s`).join(' ') : words}`;
/** "Votre Petit est seul" / "Votre Petit n'a que 3 autres atouts". */
const petitEscort = (T: number): string => (T <= 1 ? 'Votre Petit est seul' : `Votre Petit n'a que ${plural(T - 1, 'autre atout')}`);
/** Short trump names: "le 21, le 20 et le 19", "le Petit". */
const trumpList = (cards: readonly CardId[]): string => frList(cards.map((c) => (c === 'T01' ? 'le Petit' : `le ${rankOf(c)}`)));
/** "votre longue à Cœur (6 cartes)" or "votre couleur la plus longue (Pique, 4 cartes)". */
function longPhrase(f: PlanFeatures): string {
  if (!f.longSuit) return 'vos couleurs';
  return f.long >= 5 ? `votre longue à ${SUIT_NAMES[f.longSuit]} (${f.long} cartes)` : `votre couleur la plus longue (${SUIT_NAMES[f.longSuit]}, ${f.long} cartes)`;
}
/** Side suits that are short (1–3 cards) and not headed by the King: where the taker's losers are (a real long suit excepted). */
function loserSuits(hand: readonly CardId[], f: PlanFeatures): Suit[] {
  return SUITS.filter((s) => !f.kings.includes(s) && !(f.long >= 5 && s === f.longSuit) && suitLength(hand, s) >= 1 && suitLength(hand, s) <= 3);
}
/** Short suits (1–2 cards), voids excluded. */
const shortSuits = (hand: readonly CardId[]) => SUITS.filter((s) => suitLength(hand, s) >= 1 && suitLength(hand, s) <= 2);
/** The hand's trumps from 19 up. */
const topTrumps = (f: PlanFeatures): CardId[] => f.trumps.filter((c) => rankOf(c) >= 19);
/** A true sequence from the top: the 21 and the trumps right below it (21-20-19…), else empty. */
function topSequence(f: PlanFeatures): CardId[] {
  const seq: CardId[] = [];
  for (let r = 21; f.trumps.some((c) => rankOf(c) === r); r--) seq.push(`T${r}`);
  return seq.length >= 2 ? seq : [];
}
/** Side honours (R/D/C/V), highest first. */
const honoursOf = (hand: readonly CardId[]) => hand.filter((c) => !isTrump(c) && c !== 'EX' && rankOf(c) >= 11).sort((a, b) => rankOf(b) - rankOf(a));

interface Built {
  profile: string;
  title: string;
  plan: string[];
  reasons: Reason[];
}

type Conf = Reason['confidence'];
function builder(profile: string, title: string) {
  const b: Built = { profile, title, plan: [], reasons: [] };
  const say = (id: string, text: string, confidence: Conf = 'sourced', rule?: Reason['rule']) => {
    b.plan.push(text);
    if (!b.reasons.some((r) => r.id === id)) b.reasons.push(rule ? { id, text, rule, weight: 0, confidence } : { id, text, weight: 0, confidence });
  };
  return { b, say };
}

// ---------- taker templates (KB §6.1) ----------

export interface TakerCtx {
  /** The écart is still to be made (Prise/Garde before the écart): écart advice applies. */
  ecartAhead: boolean;
  /** The taker showed a poignée. */
  poignee: boolean;
}

/**
 * Near-perfect hand (T10) `[OWN]` test: 11+ trumps with 21-20-19-18 (or 12+ trumps with the 21 and the 20), every
 * side suit void or headed by its King, and at most one side card outside the King-down sequences (two with 12+
 * trumps): with more possible losers, TKR-17's "no loser" condition is out of reach.
 */
function nearPerfect(hand: readonly CardId[], f: PlanFeatures): boolean {
  const has = (r: number) => hand.includes(`T${r}`);
  const topTrumpsOk = has(21) && has(20) && ((has(19) && has(18)) || f.T >= 12);
  if (f.T < 11 || !topTrumpsOk || !SUITS.every((s) => f.voids.includes(s) || f.kings.includes(s))) return false;
  const losers = SUITS.reduce((n, s) => {
    const ranks = hand.filter((c) => suitOf(c) === s).map(rankOf).sort((a, b) => b - a);
    let top = 0;
    while (top < ranks.length && ranks[top] === 14 - top) top++;
    return n + ranks.length - top;
  }, 0);
  return losers <= (f.T >= 12 ? 2 : 1);
}

export function takerPlan(hand: readonly CardId[], ctx: TakerCtx): Built {
  const f = planFeatures(hand);
  const losers = loserSuits(hand, f);
  const top = topTrumps(f);
  const richHonours = f.honourPts >= RICH_HONOURS;

  if (nearPerfect(hand, f)) {
    const { b, say } = builder('T10', 'Main presque parfaite, pensez au chelem');
    say('TKR-17', `Avec ${f.T} atouts dont ${trumpList(top)}, vérifiez les conditions du chelem : il ne doit vous rester aucune carte perdante.`, 'sourced', 'regle.chelem');
    say('TKR-18', f.hasExcuse ? "Si vous l'annoncez, gardez l'Excuse pour le dernier pli : en chelem, elle le gagne." : "Ne l'annoncez que s'il n'y a aucun doute : un chelem annoncé et chuté coûte 200 points par adversaire.", 'sourced', 'regle.chelem');
    return b;
  }
  if (ctx.poignee) {
    const { b, say } = builder('T9', 'Poignée montrée');
    const has = (r: number) => hand.includes(`T${r}`);
    const under = has(21) && has(20) && has(19) && has(18) ? 0 : has(21) && has(20) && has(19) ? 1 : has(21) && has(20) ? 2 : 3;
    say('TKR-06', 'La défense connaît vos atouts : comptez jusqu\'à 4 atouts par défenseur.', 'sourced', 'regle.poignee');
    say('TKR-06', under === 0 ? 'Vous avez les 4 plus gros atouts : tirez atout par le haut.' : `Avant de jouer vos atouts maîtres, jouez atout en dessous ${under === 1 ? 'une fois' : under === 2 ? 'deux fois' : 'trois fois'}.`);
    return b;
  }
  if (f.O === 3 && f.T >= 8 && f.long < 5 && !richHonours) {
    const { b, say } = builder('T6', 'Trois bouts, pas de longue');
    say('ECA-11', 'Avec les trois bouts, il ne vous faut que 36 points : les points de l\'écart et ceux que vous ramassez en coupant peuvent suffire.', 'sourced', 'regle.points');
    if (f.voids.length > 0) say('ECA-11', `Servez-vous de votre coupe ${atSuits(f.voids.slice(0, 1))} pour ramasser les points de la défense.`);
    else if (ctx.ecartAhead) say('ECA-11', 'À l\'écart, faites une seule coupe et gardez trois cartes dans chaque autre couleur.', 'sourced', 'regle.ecart');
    say('TKR-14', `Jouez le Petit sous un atout maître${hand.includes('T21') ? ' (le 21)' : ''} quand la défense ne peut plus monter.`, 'own', 'regle.petit-au-bout');
    return b;
  }
  if (f.hasPetit && f.T <= 5) {
    const { b, say } = builder('T7', 'Petit mal protégé');
    const cut = f.voids.length > 0 ? ` dès qu'on joue ${atSuits(f.voids.slice(0, 1))}` : f.singletons.length > 0 ? ` dès que votre singleton ${atSuits(f.singletons.slice(0, 1))} est tombé` : ' à la première occasion';
    say('TKR-14', `${f.T <= 1 ? 'Votre Petit est seul' : `${petitEscort(f.T)} pour l'escorter`} : coupez avec lui${cut}.`, 'own', 'regle.petit-au-bout');
    if (hand.includes('T21')) say('TKR-14', 'Ou jouez-le sous le 21 quand la défense n\'a plus d\'atout plus fort.', 'own', 'regle.petit-au-bout');
    say('BID-05', 'Ne comptez pas sur le Petit au bout : la défense va le chasser.', 'sourced', 'regle.petit-au-bout');
    return b;
  }
  if (!f.hasPetit && f.T >= 7 && hand.includes('T21') && hand.includes('T20') && hand.includes('T19')) {
    const { b, say } = builder('T8', 'Chasse au Petit');
    say('TKR-15', 'Vous n\'avez pas le Petit mais le 21, le 20 et le 19 : vous pourrez le chasser en tirant atout par le haut.');
    say('TKR-07', losers.length > 0
      ? `Ne lancez la chasse qu'une fois vos couleurs à l'abri : videz d'abord vos perdantes ${atSuits(losers)}.`
      : 'Ne lancez la chasse qu\'une fois vos couleurs à l\'abri, sinon la défense se défausse de ses points.');
    if (f.long >= 5) say('TKR-03', `Entre-temps, jouez ${longPhrase(f)} pour user leurs atouts.`);
    return b;
  }
  const strongTrumps = f.T >= 9 && f.big >= 3;
  if (strongTrumps && richHonours) {
    const { b, say } = builder('T1', 'Atouts forts et beaux honneurs');
    const seq = topSequence(f);
    say('TKR-01', seq.length > 0 ? `Tirez atout en partant de votre séquence (${trumpList(seq)}) pour vider la défense.` : 'Tirez atout avec vos gros atouts pour vider la défense.');
    if (losers.length > 0) say('TKR-05', `Jouez tôt vos rares perdantes ${atSuits(losers)}.`);
    if (f.hasPetit) say('TKR-13', 'Le Petit au bout est jouable : gardez-le pour le dernier pli quand les atouts adverses sont tombés.', 'sourced', 'regle.petit-au-bout');
    if (f.T + (f.hasExcuse ? 1 : 0) >= 10) say('TKR-16', `Avec ${f.T} atouts${f.hasExcuse ? " et l'Excuse" : ''}, pensez à montrer une poignée si le contrat est sûr.`, 'sourced', 'regle.poignee');
    return b;
  }
  // T2, losers first: strong trumps with few honours, or 7+ trumps without a long suit (between the KB rows) `[OWN]`.
  const t2 = (title: string): Built => {
    const { b, say } = builder('T2', title);
    say('TKR-05', losers.length > 0 ? `Ne tirez pas atout tout de suite : videz d'abord vos perdantes ${atSuits(losers)}.` : 'Ne tirez pas atout tout de suite : videz d\'abord vos cartes perdantes.');
    if (f.long >= 5) say('TKR-04', `Affranchissez ${longPhrase(f)}, puis tirez atout.`);
    say('TKR-01', top.length > 0 ? `Gardez ${trumpList(top)} pour reprendre la main.` : 'Tirez atout ensuite, une fois vos perdantes parties.');
    return b;
  };
  if (strongTrumps) return t2('Atouts forts, peu d\'honneurs');
  if (f.T >= 6 && f.long >= 5 && f.longSuit) {
    const { b, say } = builder('T3', 'Longue couleur et atouts moyens');
    say('TKR-03', `Jouez ${longPhrase(f)} à chaque prise de main : chaque tour force la défense à couper ou à se défausser.`);
    if (f.voids.length > 0) say('ECA-03', `Coupez ${atSuits(f.voids.slice(0, 1))} quand il le faut, sans plus : chaque coupe raccourcit vos ${f.T} atouts.`);
    else if (ctx.ecartAhead) say('ECA-03', `Avec ${f.T} atouts, ne vous créez pas deux coupes à l'écart : la défense vous déborderait.`, 'sourced', 'regle.ecart');
    if (ctx.ecartAhead && f.long >= 6) say('ECA-05', `À l'écart, gardez votre longue à ${SUIT_NAMES[f.longSuit]} entière, Cavalier et Valet compris.`, 'sourced', 'regle.ecart');
    else if (top.length > 0) say('TKR-01', `Gardez ${trumpList(top)} pour reprendre la main.`);
    else if (b.plan.length < 2) say('TKR-05', 'Ne videz pas vos atouts avant d\'avoir joué vos perdantes.');
    return b;
  }
  if (f.T >= 7 && !richHonours) return t2('Bons atouts, peu d\'honneurs');
  if (richHonours) {
    const { b, say } = builder('T4', f.T >= 7 ? 'Atouts moyens, beaux honneurs' : 'Atouts faibles, beaux honneurs');
    say('TKR-01', `Jouez ${longPhrase(f)} pour faire tomber les atouts adverses ; n'ouvrez pas vos couleurs courtes.`);
    say('TKR-08', f.kings.length > 0
      ? `Vos Rois (${suitNames(f.kings)}) sont vos entrées : ne les jouez pas en tête trop tôt.`
      : `Vos honneurs (${cardList(honoursOf(hand).slice(0, 3))}) sont vos entrées : ne les jouez pas en tête.`);
    say('TKR-09', 'Sans la maîtrise des atouts, cédez quelques points pour pouvoir couper ; le Petit au bout est peu probable.');
    return b;
  }
  const { b, say } = builder('T5', 'Main faible, limiter la casse');
  if (f.hasPetit) say('TKR-14', 'Coupez avec le Petit à la première occasion pour le mettre à l\'abri.', 'own', 'regle.petit-au-bout');
  say('TKR-01', `Rejouez ${longPhrase(f)} à chaque prise de main.`);
  if (f.hasExcuse) say('TKR-12', 'Jouez l\'Excuse tôt, sur un pli que vous ne pouvez pas gagner.', 'sourced', 'regle.excuse');
  if (b.plan.length < 2) say('TKR-05', 'Ne gaspillez pas vos atouts : comptez sur les erreurs de la défense.');
  return b;
}

// ---------- defender templates (KB §6.2) ----------

export interface DefenderCtx {
  /** The chien, when it was shown (Prise/Garde, after the bidding). */
  chienSeen: readonly CardId[];
  contract: InfoSet['contract'];
  /** The taker's poignée, once shown. */
  takerPoignee: InfoSet['poignees'][number] | undefined;
}

export function defenderPlan(hand: readonly CardId[], ctx: DefenderCtx): Built {
  const f = planFeatures(hand);
  const chienTrumps = ctx.chienSeen.filter(isTrump);
  const chienKnown = ctx.chienSeen.length > 0;
  const short = shortSuits(hand);
  const poignee = ctx.takerPoignee;

  if (poignee) {
    const { b, say } = builder('D7', 'Poignée du preneur');
    // Against a double or triple poignée, KB DEF-63 leaves trump leads open: no blanket "stop trumps" then.
    say('DEF-61', poignee.size === 'simple'
      ? `Le preneur a montré ${poignee.cards.length} atouts : arrêtez de jouer atout et notez les gros atouts qui manquent.`
      : `Le preneur a montré ${poignee.cards.length} atouts : notez les gros atouts qui manquent, vous connaissez presque tout son atout.`, 'sourced', 'regle.poignee');
    say('DEF-48', 'Défaussez vos points le plus tôt possible : ses atouts gagneront les derniers plis.');
    if (poignee.size !== 'simple') say('DEF-63', 'Contre une poignée double ou triple, le faire couper marche rarement : s\'il ne tire pas atout, rejouer atout peut être meilleur.');
    else if (f.hasExcuse) say('D7', 'Gardez l\'Excuse pour un pli où vous ne voulez pas lui donner de points.');
    return b;
  }
  if (chienKnown && chienTrumps.length >= 3) {
    const { b, say } = builder('D9', 'Chien riche en atouts');
    say('DEF-60', `Le chien contenait ${plural(chienTrumps.length, 'atout')} (${trumpList(chienTrumps)}) : attendez-vous à une poignée.`, 'sourced', 'regle.chien');
    say('DEF-60', f.hasPetit ? 'Entamez des couleurs, pas atout, et cachez votre Petit : ne le jouez que protégé.' : 'Entamez des couleurs, pas atout : le preneur a de quoi tirer atout seul.', 'sourced', 'regle.chien');
    return b;
  }
  if (chienKnown && chienTrumps.length <= 1 && !f.hasPetit && (ctx.contract === 'prise' || ctx.contract === 'garde')) {
    const { b, say } = builder('D8', 'Chien pauvre en atouts, chasse au Petit');
    say('DEF-60', `Le chien n'avait ${chienTrumps.length === 0 ? 'aucun atout' : 'qu\'un atout'} : le preneur est sans doute court, la chasse au Petit est intéressante.`, 'sourced', 'regle.chien');
    say('DEF-31', f.T >= 7 ? `Avec ${f.T} atouts : dans le système FFT, entamer un atout impair signale au moins 7 atouts.` : 'Laissez le partenaire le plus long en atout mener la chasse.');
    if (f.big > 0) say('DEF-24', 'Si un partenaire a de gros atouts derrière le preneur, jouez dans la coupe du preneur : c\'est le 2 pour 1.');
    return b;
  }
  // D4 needs 5+ trumps with two big ones (KB §6.2); a longer but low holding cannot defend the Petit alone either (D3).
  if (f.hasPetit && (f.T <= 4 || f.big < 2)) {
    const { b, say } = builder('D3', f.T <= 4 ? 'Petit à protéger, peu d\'atouts' : 'Petit à protéger, atouts trop bas');
    say('DEF-55', f.T <= 4
      ? `${petitEscort(f.T)} : comptez sur vos partenaires pour le sauver.`
      : `${f.T} atouts mais ${f.big === 0 ? 'aucun gros' : 'un seul gros'} (16 à 21) : trop bas pour défendre le Petit seul, comptez sur vos partenaires pour le sauver.`, 'sourced', 'regle.petit-au-bout');
    // No Petit signal by a big trump (KB D-3, as the card advice): with the Excuse, the one Excuse signal is DEF-34's "stop".
    if (f.hasExcuse && f.T <= 5) say('DEF-34', 'Avec l\'Excuse : mettez-la sur la première entame atout de vos partenaires. Dans le système FFT, elle dit « arrêtez l\'atout ».');
    say('DEF-57', short.length > 0 ? `Jouez dans la coupe du preneur et n'entamez pas vos couleurs courtes (${suitNames(short)}).` : 'Jouez dans la coupe du preneur : chaque coupe lui coûte un atout.');
    return b;
  }
  if (f.hasPetit) {
    const { b, say } = builder('D4', 'Petit bien gardé');
    say('DEF-55', `Avec ${f.T} atouts, défendez le Petit vous-même.`, 'sourced', 'regle.petit-au-bout');
    say('DEF-29', 'Quand le preneur tire atout, montez juste ce qu\'il faut pour le faire payer avec ses atouts maîtres.', 'sourced', 'regle.monter');
    if (f.T >= 6 && f.big >= 2) say('DEF-55', 'Avec une main forte, visez le Petit au bout pour la défense.', 'sourced', 'regle.petit-au-bout');
    return b;
  }
  if (f.T >= 5 && f.big >= 1 && f.held.length > 0) {
    const { b, say } = builder('D1', 'Main forte en défense');
    const lead = f.longSuit !== null && f.held.includes(f.longSuit) ? f.longSuit : f.held[0];
    say('DEF-10', `Entamez votre couleur tenue ${atSuits([lead])} (ou un Roi) : vous montrez votre force.`);
    const smalls = f.trumps.filter((c) => rankOf(c) < 16);
    say('DEF-27', smalls.length > 0
      ? `Jouez vos petits atouts (${trumpList(smalls.slice(-2))}) pour dépouiller vos partenaires ; gardez vos gros atouts.`
      : 'Ne jouez pas vos gros atouts en tête : laissez vos partenaires se défausser sur eux.');
    return b;
  }
  if (f.T >= 6) {
    const { b, say } = builder('D2', 'Capitaine de la défense');
    say('DEF-64', `Avec ${f.T} atouts, vous serez sans doute le capitaine de la défense : soyez offensif.`);
    say('DEF-64', `Si vous tenez la longue du preneur, rejouez atout ; si sa longue est votre couleur courte, entamez plutôt ${longPhrase(f)}.`);
    return b;
  }
  if (f.honourPts >= RICH_HONOURS) {
    const { b, say } = builder('D5', 'Fournisseur de points');
    say('DEF-42', 'Cherchez vite la coupe du preneur : c\'est là que vos points se défaussent sans risque.');
    say('DEF-47', `Chargez vos honneurs (${cardList(honoursOf(hand).slice(0, 3))}) quand un partenaire gagne sûrement le pli.`);
    say('DEF-41', 'Défaussez d\'abord les honneurs les plus menacés (Dame ou Cavalier seuls, Roi second).');
    return b;
  }
  const { b, say } = builder('D6', 'Main faible en défense');
  say('DEF-10', short.length > 0 ? `Entamez une couleur courte (${suitNames(short)}) ou un doubleton.` : 'Entamez une couleur courte ou un doubleton.');
  if (f.T > 0) say('DEF-28', 'Pour couper, utilisez un atout moyen (12 à 17) plutôt qu\'un petit ou un gros.', 'sourced', 'regle.couper');
  say('DEF-21', 'Ne prenez pas la main sur l\'entame du preneur, mais ne lui laissez aucun pli gratuit.');
  return b;
}

// ---------- the coach's first look ----------

/**
 * The hand the plan is about, so the plan stays the same through the deal: the current hand plus
 * this seat's played cards; for the taker during the écart, the 18 dealt cards (the chien set aside).
 */
export function planHand(info: InfoSet): CardId[] {
  const played = info.tricks.flatMap((t) => t.cards.filter((p) => p.seat === info.seat).map((p) => p.card));
  const hand = [...info.hand, ...played];
  if (info.phase === 'ecart' && info.taker === info.seat) return hand.filter((c) => !info.chienSeen.includes(c));
  return hand;
}

export function handPlan(info: InfoSet): HandPlan {
  const hand = planHand(info);
  const hp = handPoints(hand);
  const strength = { points: hp.total, lines: hp.lines };
  const defenderCtx: DefenderCtx = {
    chienSeen: info.chienSeen,
    contract: info.contract,
    takerPoignee: info.taker !== null && info.taker !== info.seat ? info.poignees.find((p) => p.seat === info.taker) : undefined,
  };
  if (info.phase === 'bidding' || info.taker === null) {
    const bid = bidAdvice(info).recommended;
    const taker = takerPlan(hand, { ecartAhead: bid !== 'garde_sans' && bid !== 'garde_contre', poignee: false });
    const defence = defenderPlan(hand, defenderCtx);
    const primary = bid === 'passe' ? defence : taker;
    const plan = [
      `Si vous prenez (${lowerFirst(taker.title)}) : ${lowerFirst(taker.plan[0])}`,
      `En défense (${lowerFirst(defence.title)}) : ${lowerFirst(defence.plan[0])}`,
      `Enchère conseillée : ${bid === 'passe' ? 'Passe' : contractLabel(bid)} (main de ${hp.total} points).`,
    ];
    return { profile: primary.profile, title: primary.title, strength, plan, reasons: [...primary.reasons, ...(primary === taker ? defence : taker).reasons] };
  }
  const built = info.taker === info.seat
    ? takerPlan(hand, {
      ecartAhead: info.phase === 'ecart' && (info.contract === 'prise' || info.contract === 'garde'),
      poignee: info.poignees.some((p) => p.seat === info.seat),
    })
    : defenderPlan(hand, defenderCtx);
  return { profile: built.profile, title: built.title, strength, plan: built.plan.slice(0, 4), reasons: built.reasons };
}

/** Lower-case the first letter unless it starts a proper noun or a card ("Petit", "Roi"…). */
function lowerFirst(s: string): string {
  return /^(Petit|Roi|Dame|Cavalier|Valet|Excuse|Pique|Cœur|Carreau|Trèfle|Garde|Prise)\b/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1);
}
