import { type CardId, SUIT_NAMES, isOudler, isTrump, points, rankOf } from '../engine/cards';
import type { Bid } from '../engine/game';
import { type Contract, MULT, contractLabel } from '../engine/scoring';
import type { InfoSet } from '../knowledge/infoset';
import { SUITS, handPoints, suitLength } from './handEval';
import { frList } from './fr';
import type { Reason } from './types';

// Bidding advice from Scale A (strategy KB §2.1) plus the qualitative heuristics BID-02…BID-17 and MIS-01/02 (§2.2, §7).

export const BID_THRESHOLDS: Record<Contract, number> = { prise: 40, garde: 56, garde_sans: 71, garde_contre: 81 };

export type Verdict = 'recommandé' | 'limite' | 'déconseillé' | 'impossible';

export interface BidOption {
  bid: Bid;
  verdict: Verdict;
  mult: number;
  chien: string;
  vsPrevious: string;
  /** Points won or lost per defender at the minimum: 25 × mult. */
  stakeMin: number;
  /** Petit au bout bonus: 10 × mult. */
  petitAuBoutValue: number;
  /** Scale A total (Prise, Garde) or total with shape (Sans, Contre); the plain total for Passe. */
  score: number;
  /** `score` plus the soft heuristics' point adjustments (BID-02, BID-04, BID-06, BID-07, BID-09, BID-15, BID-16, BID-17); the verdict compares it to the threshold. */
  adjusted: number;
  /** The bid's Scale A threshold; for Passe, the Prise threshold (pass below it). */
  threshold: number;
  reasons: Reason[];
  /** The point adjustments among `reasons` (same objects), in order; their weights sum to `adjusted − score`. */
  adjustments: Reason[];
}

export interface BidAdvice {
  recommended: Bid;
  options: BidOption[];
}

const CONTRACTS: readonly Contract[] = ['prise', 'garde', 'garde_sans', 'garde_contre'];
const MARGIN = 4;

const CHIEN: Record<Contract, string> = {
  prise: 'Le chien est montré à tous puis vous écartez 6 cartes.',
  garde: 'Le chien est montré à tous puis vous écartez 6 cartes.',
  garde_sans: 'Le chien vous revient sans être vu.',
  garde_contre: 'Le chien va à la défense, sans être vu.',
};

const VS_PREVIOUS: Record<Contract, string> = {
  prise: 'Au lieu de passer, vous jouez seul contre trois pour au moins 25 points par défenseur, et vous profitez du chien.',
  garde: 'Mêmes conditions de gain que la Petite, mais tout compte double : plus de gain si vous réussissez, plus de perte si vous chutez.',
  garde_sans: "Pas d'écart : les points du chien comptent pour vous, mais vos 18 cartes doivent tenir seules, pour un enjeu doublé (×4).",
  garde_contre: "Le chien passe à la défense : il faut faire vos points sans lui, pour l'enjeu le plus lourd (×6).",
};

const fr = (n: number): string => n.toFixed(1).replace('.', ',');
const pl = (n: number, word: string): string => `${n} ${word}${n > 1 ? 's' : ''}`;
/** Decimal count with French agreement: singular below 2 ("1,5 atout"). */
const frCount = (n: number, word: string): string => `${fr(n)} ${word}${n >= 2 ? 's' : ''}`;
/** "7 atouts dont 3 gros (16–21)", "5 atouts, aucun gros (16–21)", "aucun atout". */
function trumpsPhrase(n: number, big: number): string {
  if (n === 0) return 'aucun atout';
  return big > 0 ? `${pl(n, 'atout')} dont ${big} gros (16–21)` : `${pl(n, 'atout')}, aucun gros (16–21)`;
}

const playable = (r: BidOption | null): boolean => r !== null && r.verdict !== 'déconseillé' && r.verdict !== 'impossible';

function lower(v: Verdict): Verdict {
  return v === 'recommandé' ? 'limite' : v === 'limite' ? 'déconseillé' : v;
}

function baseVerdict(score: number, threshold: number): Verdict {
  if (score >= threshold + MARGIN) return 'recommandé';
  if (score >= threshold - MARGIN) return 'limite';
  return 'déconseillé';
}

function handFacts(hand: readonly CardId[]) {
  const trumps = hand.filter(isTrump);
  const bigTrumps = trumps.filter((c) => rankOf(c) >= 16).length;
  const oudlers = hand.filter(isOudler).length;
  const hasPetit = hand.includes('T01');
  const kings = SUITS.filter((s) => hand.includes(`${s}14`));
  const voids = SUITS.filter((s) => suitLength(hand, s) === 0);
  const longSuits = SUITS.filter((s) => suitLength(hand, s) >= 5);
  // A suit is controlled by its King or by a void (you can trump it); with an écart (Prise, Garde)
  // a singleton or doubleton counts too, since the écart can clear it.
  const hardControls = SUITS.filter((s) => kings.includes(s) || voids.includes(s)).length;
  const controls = SUITS.filter((s) => kings.includes(s) || suitLength(hand, s) <= 2).length;
  // BID-08: expected chien contents, T counting the Excuse.
  const t = trumps.length + (hand.includes('EX') ? 1 : 0);
  const chienTrumps = (6 * (22 - t)) / 60;
  const chienPoints = (6 * (91 - hand.reduce((s, c) => s + points(c), 0))) / 60;
  return { nTrumps: trumps.length, bigTrumps, oudlers, hasPetit, kings, voids, longSuits, controls, hardControls, chienTrumps, chienPoints };
}

/** The risk behind each hard red flag, for the BID-01 conclusion ("à cause du …"). */
const RISK: Record<string, string> = {
  'BID-05': 'du Petit mal protégé',
  'MIS-02': "d'un chien qui ne le protégera pas",
  'BID-11': "du Petit qui n'est pas à l'abri",
  'BID-13': "du doute entre deux niveaux",
};

const CONTROLS_NEEDED = [3, 3, 2, 1];
/** Points per missing suit control (BID-07). */
const CONTROL_PENALTY = 2;
/**
 * BID-02 (priseAggression): how far below the Garde threshold a hand still bids Garde. Tuned in self-play
 * (scripts/tune.mjs, 5 000 deals): at 11, Gardes were half the contracts and the Garde taker won under 50%;
 * at 7 the Garde wins about 58% for a quarter of the contracts.
 */
const GARDE_REACH = 7;
const signed = (n: number): string => (n > 0 ? `+${n}` : `−${-n}`);

export function bidAdvice(info: InfoSet): BidAdvice {
  const hand = info.hand;
  const hp = handPoints(hand);
  const f = handFacts(hand);
  const priorBids = info.bids.filter((b) => b.bid !== 'passe').map((b) => b.bid as Contract);
  const highest = Math.max(-1, ...priorBids.map((b) => CONTRACTS.indexOf(b)));
  const lastAfterPasses = info.bids.length === 3 && priorBids.length === 0;
  const longName = f.longSuits.length > 0 ? SUIT_NAMES[f.longSuits[0]] : '';

  let gardeRow: BidOption | null = null;
  const rows: BidOption[] = CONTRACTS.map((c, i) => {
    const label = contractLabel(c);
    const threshold = BID_THRESHOLDS[c];
    const shaped = c === 'garde_sans' || c === 'garde_contre';
    const score = shaped ? hp.withShape : hp.total;
    const mult = MULT[c];
    const row: BidOption = {
      bid: c, verdict: 'impossible', mult, chien: CHIEN[c], vsPrevious: VS_PREVIOUS[c],
      stakeMin: 25 * mult, petitAuBoutValue: 10 * mult, score, adjusted: score, threshold, reasons: [], adjustments: [],
    };
    const add = (id: string, text: string, weight: number, confidence: Reason['confidence'] = 'sourced', rule?: Reason['rule']) =>
      row.reasons.push(rule ? { id, text, rule, weight, confidence } : { id, text, weight, confidence });
    const downgrade = (id: string, text: string, confidence: Reason['confidence'] = 'sourced', rule?: Reason['rule']) => {
      row.verdict = lower(row.verdict);
      add(id, text, -1, confidence, rule);
    };

    if (i <= highest) {
      add('AUCTION', `Un joueur a déjà annoncé ${contractLabel(CONTRACTS[highest])} : il faut annoncer plus haut que lui.`, 0, 'sourced', 'regle.encheres');
      return row;
    }

    // Soft heuristics adjust the count in points (they never compound into several verdict steps);
    // only the hard red flags below (unprotected Petit, BID-11, BID-13) lower the verdict itself.
    const weakPetit = f.hasPetit && f.nTrumps <= 4;
    const adjustments: Reason[] = [];
    const adjust = (id: string, text: string, pts: number, confidence: Reason['confidence'] = 'sourced', rule?: Reason['rule']) => {
      const full = `${text} (${signed(pts)} points).`;
      adjustments.push(rule ? { id, text: full, rule, weight: pts, confidence } : { id, text: full, weight: pts, confidence });
    };

    const needed = CONTROLS_NEEDED[f.oudlers];
    const controls = shaped ? f.hardControls : f.controls;
    if (controls < needed) {
      const how = shaped ? 'Roi ou coupe' : 'Roi, coupe ou courte couleur que l\'écart peut vider';
      // Counting a short suit as a control (the écart can clear it) is our own reading of BID-07.
      adjust('BID-07', `${f.oudlers === 0 ? 'Sans bout' : `Avec ${pl(f.oudlers, 'bout')}`}, il faut tenir ${pl(needed, 'couleur')} (${how}) ; ${controls === 0 ? "vous n'en tenez aucune" : `vous n'en tenez que ${controls}`}`, -CONTROL_PENALTY * (needed - controls), shaped ? 'sourced' : 'own', 'regle.points');
    }
    if (f.oudlers === 3 && !weakPetit && (f.nTrumps < 7 || f.bigTrumps < 2)) {
      adjust('BID-06', `Vous avez les trois bouts mais seulement ${trumpsPhrase(f.nTrumps, f.bigTrumps)} : comptez sur la perte du Petit, et l'objectif passerait de 36 à 41 points`, -5, 'sourced', 'regle.points');
    }
    if (!shaped && f.longSuits.length === 0) {
      adjust('BID-04', 'Aucune couleur de 5 cartes : sans longue pour faire tomber les atouts adverses, la main vaut un peu moins que son compte', -2);
    }
    if (priorBids.length > 0) {
      adjust('BID-16', 'Un joueur a déjà annoncé : les atouts et les bouts sont chez lui, votre main vaut moins que son compte', -3, 'own', 'regle.encheres');
    }
    if (c === 'garde' && f.nTrumps >= 7 && f.longSuits.length > 0) {
      adjust('BID-15', `${f.nTrumps} atouts et une longue à ${longName} : c'est le moteur classique d'une Garde`, 5);
    }
    if (lastAfterPasses && !shaped) {
      adjust('BID-17', 'Les trois autres ont passé : sur une main limite, prendre se défend plutôt que de laisser redistribuer', 3, 'own', 'regle.encheres');
    }
    if (c === 'garde_sans') {
      adjust('BID-09', `Pas d'écart en Garde Sans : vos 18 cartes doivent gagner seules, mais les ${frCount(f.chienPoints, 'point')} moyens du chien comptent pour vous en réserve`, Math.round(f.chienPoints), 'sourced', 'regle.chien');
    }
    // BID-02 [DISPUTED]: a hand close to Garde strength, on its own count minus penalties (bonuses
    // excluded), bids Garde rather than a half-paying Prise. Only as the opening bid: after an
    // earlier bid the Prise is gone and BID-16 says to overcall only with a real overcall hand.
    const penalized = score + adjustments.filter((r) => r.weight < 0).reduce((s, r) => s + r.weight, 0);
    const reach = c === 'garde' && !weakPetit && priorBids.length === 0 && penalized < threshold && penalized >= threshold - GARDE_REACH;
    if (reach) {
      adjust('BID-02', 'Votre main est proche de la Garde : la Petite paie moitié moins pour les mêmes conditions de gain, préférez la Garde', GARDE_REACH, 'disputed', 'regle.score');
    }
    const adjusted = score + adjustments.reduce((s, r) => s + r.weight, 0);
    row.adjusted = adjusted;
    row.adjustments = adjustments;
    if (c === 'garde') gardeRow = row;

    // BID-01: the (adjusted) Scale A count against the threshold; its conclusion is written once the final verdict is known.
    const base0 = baseVerdict(adjusted, threshold);
    // A verdict reached only through the disputed BID-02 stays 'limite'.
    const base: Verdict = reach && base0 === 'recommandé' ? 'limite' : base0;
    row.verdict = base;
    const shapeNote = shaped ? ', distribution comprise' : '';
    // The count shown excludes the disputed BID-02: it is a policy, not points the hand holds.
    const counted = adjusted - (reach ? GARDE_REACH : 0);
    const adjNote = counted !== score ? ` (${counted} après ajustements)` : '';
    const bid01: Reason = { id: 'BID-01', text: '', rule: 'regle.contrats', weight: adjusted - threshold, confidence: 'sourced' };
    row.reasons.push(bid01);

    // BID-03: trump height over count.
    const height = f.bigTrumps >= 4 ? `des atouts hauts qui gagnent des plis${f.hasPetit ? ' et protègent le Petit' : ''}`
      : f.bigTrumps <= 1 && f.nTrumps >= 6 ? 'la hauteur compte plus que le nombre, et des petits atouts se font surcouper'
      : 'la hauteur des atouts compte plus que leur nombre';
    add('BID-03', `Vous avez ${trumpsPhrase(f.nTrumps, f.bigTrumps)} : ${height}.`, 0);
    row.reasons.push(...adjustments);

    // Hard red flags: each lowers the verdict one step.
    if (weakPetit) {
      const escort = f.nTrumps <= 1 ? "Votre Petit n'est accompagné d'aucun autre atout" : `Votre Petit n'est accompagné que de ${f.nTrumps - 1} autre${f.nTrumps > 2 ? 's' : ''} atout${f.nTrumps > 2 ? 's' : ''}`;
      downgrade('BID-05', `${escort} : il sera chassé, ne compte pas et devient un risque.`, 'sourced', 'regle.petit-au-bout');
      if (c === 'garde') downgrade('MIS-02', `Garder avec un Petit si peu gardé en comptant sur le chien est une erreur classique : il ne contient en moyenne que ${frCount(f.chienTrumps, 'atout')}.`, 'sourced', 'regle.petit-au-bout');
    }
    // BID-11: Sans/Contre need a safe Petit (sans chien ni écart pour le protéger).
    if (shaped && f.hasPetit && (weakPetit || (f.voids.length > 0 && f.nTrumps < 8))) {
      const why = weakPetit ? `Pour une ${label}, il faut un Petit à l'abri` : `Une coupe ne suffit pas pour une ${label}`;
      downgrade('BID-11', `${why} : avec ${pl(f.nTrumps, 'atout')}, votre Petit risque de tomber, et sa perte serait multipliée par ${mult}.`, 'sourced', 'regle.petit-au-bout');
    }
    // BID-13: never a Sans or Contre on hope; only when the count itself is borderline (not after other downgrades).
    if (shaped && base === 'limite') {
      downgrade('BID-13', `Entre deux niveaux, choisissez le plus bas : on ne fait pas une ${label} sur un espoir.`);
    }

    // Explanations that do not change the verdict.
    if (c === 'prise') {
      add('BID-02', 'Certains joueurs évitent la Petite : elle paie moitié moins que la Garde pour les mêmes conditions et annonce une main moyenne. Elle reste un bon choix pour apprendre.', 0, 'disputed', 'regle.score');
      if (f.oudlers >= 2 && adjusted < BID_THRESHOLDS.prise) {
        add('MIS-01', `${pl(f.oudlers, 'bout')} ne suffisent pas : ils baissent l'objectif, mais ce sont les atouts et une longue qui font les points.`, -1, 'sourced', 'regle.points');
      }
    }
    if (!shaped) {
      add('BID-08', `Le chien apportera en moyenne ${frCount(f.chienTrumps, 'atout')} et ${frCount(f.chienPoints, 'point')} : ne comptez pas sur un chien miracle.`, 0, 'own', 'regle.chien');
      if (f.nTrumps < 6 && f.kings.length >= 2) {
        add('BID-14', `Peu d'atouts mais ${pl(f.kings.length, 'Roi')} : seules vos entrées (Rois, Roi-Dame) comptent vraiment.`, 0);
      }
    }
    // BID-12 on the final verdicts of both rows (after the red flags above).
    if (c === 'garde_sans' && playable(gardeRow) && playable(row)) {
      add('BID-12', 'Garde et Garde Sans semblent jouables : la Sans paie double mais sans écart ; une Garde sûre peut rapporter plus qu\'une Sans fragile.', 0, 'own');
    }
    if (c === 'garde_contre') {
      add('BID-10', `En Garde Contre, les ${frCount(f.chienPoints, 'point')} moyens du chien vont à la défense, et une chute coûte ×6.`, 0, 'sourced', 'regle.chien');
    }

    const v = row.verdict;
    const risks = frList(row.reasons.filter((r) => r.weight === -1 && RISK[r.id]).map((r) => RISK[r.id]).filter((x, k, a) => a.indexOf(x) === k));
    const lowered = v !== base;
    const conclusion = v === 'recommandé' ? `la main tient la ${label}`
      : lowered ? `${base === 'recommandé' ? `le compte suffit pour la ${label}, mais` : `le compte est juste pour la ${label}, et`} le verdict est abaissé à cause ${risks}`
      : v === 'limite' && reach ? `le compte est un peu court, mais la main est proche de la Garde (règle discutée, voir le conseil)`
      : v === 'limite' ? `c'est juste pour une ${label}`
      : `c'est trop faible pour une ${label}`;
    bid01.text = `Votre main vaut ${score} points${shapeNote}${adjNote}${shaped ? ',' : ''} pour un seuil de ${threshold} : ${conclusion}.`;
    return row;
  });

  // Same BID-02 message on the Prise row when the Garde row applies it.
  if (rows[1].reasons.some((r) => r.id === 'BID-02')) {
    const note = rows[0].reasons.find((r) => r.id === 'BID-02');
    if (note) note.text = 'Avis partagés sur la Petite : elle paie moitié moins que la Garde pour les mêmes conditions de gain. Votre main étant proche de la Garde, la Garde est conseillée.';
  }

  const recommended = pickRecommended(rows);
  const priseAdj = rows[0].adjusted;
  const anyGood = rows.some((r) => r.verdict === 'recommandé');
  const passe: BidOption = {
    bid: 'passe',
    verdict: recommended === 'passe' ? 'recommandé' : anyGood ? 'déconseillé' : 'limite',
    mult: 0, chien: '', vsPrevious: '', stakeMin: 0, petitAuBoutValue: 0, adjustments: [],
    score: hp.total, adjusted: hp.total, threshold: BID_THRESHOLDS.prise,
    reasons: [
      recommended === 'passe'
        ? highest >= 0 && hp.total >= BID_THRESHOLDS.prise
          ? { id: 'BID-01', text: `Votre main vaut ${hp.total} points, pas assez pour annoncer plus haut que ${contractLabel(CONTRACTS[highest])} : passez.`, rule: 'regle.encheres', weight: 1, confidence: 'sourced' }
          : { id: 'BID-01', text: `Votre main vaut ${hp.total} points${priseAdj !== hp.total ? ` (${priseAdj} après ajustements)` : ''}, trop peu pour jouer seul contre trois : passez.`, rule: 'regle.contrats', weight: 1, confidence: 'sourced' }
        : { id: 'BID-01', text: `Votre main vaut ${hp.total} points : passer laisserait filer un contrat jouable (${contractLabel(recommended)}).`, rule: 'regle.contrats', weight: -1, confidence: 'sourced' },
    ],
  };
  return { recommended, options: [passe, ...rows] };
}

/** Highest still-possible bid whose adjusted score reaches its threshold and whose final verdict is not 'déconseillé'; else passe (KB BID-01 bands, after overrides). */
function pickRecommended(rows: BidOption[]): Bid {
  const best = [...rows].reverse().find((r) => r.verdict !== 'impossible' && r.verdict !== 'déconseillé' && r.adjusted >= r.threshold);
  return best ? best.bid : 'passe';
}
