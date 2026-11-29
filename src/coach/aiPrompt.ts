import { type CardId, type Suit, SUIT_NAMES, cardName, isOudler, isTrump, rankOf, sortHand, suitOf } from '../engine/cards';
import type { Action, Bid } from '../engine/game';
import { legalPlays } from '../engine/legality';
import { POIGNEE } from '../engine/poignee';
import { NEEDED, contractLabel } from '../engine/scoring';
import type { InfoSet } from '../knowledge/infoset';
import { capitalize, withArticle } from '../strategy/fr';
import type { HandPlan } from '../strategy/plans';
import { type Advice, tracking } from './advise';

// "Consulter votre IA": a French prompt the player copies into their own AI chat (ChatGPT, Gemini, Claude…)
// for a deeper second opinion. Built from the player's InfoSet only, so it never holds a card the player
// cannot see (other hands, an unseen chien). Seats are described by position, never by the names the
// player gave them: the text leaves the app.

/** Seats relative to the player (seat + 1 is on the right: play goes counter-clockwise). */
const WHO = ['Moi', 'Joueur de droite', "Joueur d'en face", 'Joueur de gauche'] as const;
const who = (seat: number, me: number): string => WHO[(seat - me + 4) % 4];
const whoLower = (seat: number, me: number): string => {
  const w = who(seat, me);
  return w === 'Moi' ? 'moi' : `le ${w.charAt(0).toLowerCase()}${w.slice(1)}`;
};

const SUIT_ORDER: readonly Suit[] = ['S', 'H', 'C', 'D'];
const RANK_SHORT: Record<number, string> = { 1: 'As', 11: 'Valet', 12: 'Cavalier', 13: 'Dame', 14: 'Roi' };

/** A contract in words; the lowest one shows both of its names. */
const contractText = (b: Bid): string => (b === 'passe' ? 'Passe' : b === 'prise' ? 'Petite (Prise)' : contractLabel(b));

const cards = (cs: readonly CardId[]): string => sortHand(cs).map(cardName).join(', ');

/** The hand by suit: trumps, Excuse, then each suit (voids said out loud: they matter). */
function handLines(hand: readonly CardId[]): string[] {
  const trumps = hand.filter(isTrump).sort((a, b) => rankOf(b) - rankOf(a));
  const lines = [`- Atouts (${trumps.length}) : ${trumps.length ? trumps.map((c) => (c === 'T01' ? 'Petit (1)' : String(rankOf(c)))).join(', ') : 'aucun'}`];
  lines.push(`- Excuse : ${hand.includes('EX') ? 'oui' : 'non'}`);
  for (const s of SUIT_ORDER) {
    const cs = hand.filter((c) => suitOf(c) === s).sort((a, b) => rankOf(b) - rankOf(a));
    const list = cs.map((c) => RANK_SHORT[rankOf(c)] ?? String(rankOf(c))).join(', ');
    lines.push(`- ${SUIT_NAMES[s]} (${cs.length}) : ${cs.length ? list : 'aucune carte (coupe franche)'}`);
  }
  return lines;
}

function actionText(a: Action): string {
  switch (a.type) {
    case 'bid':
      return a.bid === 'passe' ? 'Passer' : `Annoncer une ${contractText(a.bid)}`;
    case 'ecart':
      return `Écarter : ${cards(a.cards)}`;
    case 'chelem':
      return a.announce ? 'Annoncer le chelem' : 'Ne pas annoncer de chelem';
    case 'poignee':
      return a.cards ? `Annoncer une poignée de ${a.cards.length} atouts (${cards(a.cards)})` : 'Ne pas annoncer de poignée';
    case 'play':
      return `Jouer ${withArticle(a.card)}`;
  }
}

/** What the player has to decide now, with the options open to them. */
function decisionLines(info: InfoSet): string[] {
  const contracts: Bid[] = ['prise', 'garde', 'garde_sans', 'garde_contre'];
  switch (info.phase) {
    case 'bidding': {
      const top = Math.max(-1, ...info.bids.map((b) => (b.bid === 'passe' ? -1 : contracts.indexOf(b.bid))));
      const open = ['Passe', ...contracts.filter((_, i) => i > top).map(contractText)];
      return [`C'est à moi d'enchérir. Annonces possibles : ${open.join(', ')}.`];
    }
    case 'ecart':
      return [
        "J'ai pris et j'ai ajouté le chien à ma main : je dois maintenant écarter 6 cartes.",
        "Rappel des règles : ni roi ni bout à l'écart ; un atout seulement si je ne peux pas faire autrement, et il est alors montré aux autres.",
      ];
    case 'announce':
      return ["Je suis le preneur et je dois décider si j'annonce un chelem (faire tous les plis) avant que le jeu commence."];
    case 'play': {
      if (info.poigneePending) {
        const n = info.hand.filter((c) => isTrump(c) || c === 'EX').length;
        return [
          `Avant de jouer ma première carte, je dois décider si j'annonce une poignée. J'ai ${n} atouts en comptant l'Excuse (simple : ${POIGNEE.simple.trumps}, double : ${POIGNEE.double.trumps}, triple : ${POIGNEE.triple.trumps}).`,
        ];
      }
      const trick = info.tricks[info.tricks.length - 1]?.cards ?? [];
      const legal = legalPlays(info.hand, trick).legal;
      return [`C'est à moi de jouer une carte. Cartes que j'ai le droit de jouer : ${cards(legal)}.`];
    }
    default:
      return [];
  }
}

function contractLines(info: InfoSet): string[] {
  const me = info.seat;
  if (info.taker === null || info.contract === null) return ['Aucun contrat pour le moment : les enchères sont en cours.'];
  const lines: string[] = [];
  const iTake = info.taker === me;
  lines.push(
    iTake
      ? `Contrat : ${contractText(info.contract)}. C'est moi le preneur : je joue seul contre les trois autres.`
      : `Contrat : ${contractText(info.contract)}, pris par ${whoLower(info.taker, me)}. Je suis en défense avec les deux autres joueurs.`,
  );
  const needed = `Points à faire pour le preneur selon ses bouts : ${NEEDED.map((n, i) => `${i} bout${i > 1 ? 's' : ''} → ${n}`).join(', ')}.`;
  if (iTake) {
    const mine = [...info.hand, ...info.myEcart].filter(isOudler).length;
    lines.push(`J'ai ${mine} bout${mine > 1 ? 's' : ''} pour le moment : il me faut ${NEEDED[mine]} points (si j'en gagne d'autres dans les plis, le seuil baisse). ${needed}`);
  } else {
    lines.push(needed);
  }
  return lines;
}

function chienLines(info: InfoSet): string[] {
  if (info.taker === null || info.contract === null) return [];
  const me = info.seat;
  const lines: string[] = [];
  if (info.contract === 'garde_sans') lines.push("Le chien n'a pas été montré : en Garde Sans, il revient au preneur sans être vu.");
  else if (info.contract === 'garde_contre') lines.push("Le chien n'a pas été montré : en Garde Contre, il revient à la défense sans être vu.");
  else if (info.chienSeen.length > 0) lines.push(`Le chien, montré à tous : ${cards(info.chienSeen)}.`);
  if (info.myEcart.length > 0) lines.push(`Mon écart : ${cards(info.myEcart)}.`);
  if (info.shownEcartTrumps.length > 0 && info.taker !== me) lines.push(`Atouts mis à l'écart par le preneur (montrés) : ${cards(info.shownEcartTrumps)}.`);
  return lines;
}

function announceLines(info: InfoSet): string[] {
  const me = info.seat;
  const lines: string[] = [];
  if (info.phase === 'play' || info.tricks.length > 0) lines.push(`Chelem annoncé : ${info.chelemAnnounced ? 'oui, par le preneur' : 'non'}.`);
  for (const p of info.poignees) {
    lines.push(`Poignée ${p.size} annoncée par ${whoLower(p.seat, me)} (${p.cards.length} atouts montrés) : ${cards(p.cards)}.`);
  }
  return lines;
}

function trickLines(info: InfoSet): string[] {
  const me = info.seat;
  const lines: string[] = [];
  info.tricks.forEach((t, i) => {
    if (t.cards.length === 0 && t.winner === null) {
      lines.push(`Pli ${i + 1} (en cours) : personne n'a encore joué ; c'est ${whoLower(t.leader, me)} qui entame.`);
      return;
    }
    const played = t.cards.map((p) => `${who(p.seat, me)} : ${cardName(p.card)}`).join(' ; ');
    if (t.winner === null) {
      lines.push(`Pli ${i + 1} (en cours ; entame : ${whoLower(t.leader, me)}) → ${played}.`);
    } else {
      lines.push(`Pli ${i + 1} (entame : ${whoLower(t.leader, me)}) → ${played}. Remporté par ${whoLower(t.winner, me)}.`);
    }
  });
  return lines.length ? lines : ['Aucun pli joué pour le moment.'];
}

function adviceLines(info: InfoSet, advice: Advice): string[] {
  const lines = [`Recommandation : ${actionText(advice.recommended)}.`];
  if (advice.why.length) lines.push('Pourquoi, selon le coach :', ...advice.why.map((r) => `- ${r.text}`));
  if (advice.alternative) lines.push(`Autre possibilité envisagée : ${actionText(advice.alternative.action)}. ${advice.alternative.whyWorse}`);
  // Recomputed with seats by position: the coach's own lines use the names given in the settings.
  const tracked = tracking(info, (seat) => capitalize(whoLower(seat, info.seat)));
  if (tracked.length) lines.push('Ce que le coach suit dans la donne :', ...tracked.map((l) => `- ${l}`));
  return lines;
}

/** The whole prompt, in French, ready to paste. `plan` is the coach's plan for this hand, when there is one. */
export function aiPrompt(info: InfoSet, advice: Advice, plan?: HandPlan): string {
  const me = info.seat;
  const section = (title: string, lines: string[]) => (lines.length ? ['', `## ${title}`, ...lines] : []);
  const bids = info.bids.map((b) => `- ${who(b.seat, me)} : ${contractText(b.bid)}`);
  return [
    "Bonjour ! Je joue au tarot à 4 joueurs (règles officielles de la Fédération Française de Tarot) dans une application d'entraînement, contre trois joueurs gérés par l'ordinateur. Je cherche à progresser.",
    "L'application a un coach qui m'a donné un conseil pour le coup que je dois jouer maintenant. J'aimerais ton analyse d'expert, plus approfondie : es-tu d'accord, et pourquoi ?",
    '',
    "Important : la description ci-dessous contient uniquement ce que je vois à la table. Je ne connais pas les mains des autres joueurs ; ne suppose pas leurs cartes, déduis seulement ce qui peut l'être des enchères et des cartes déjà jouées. Si une information te manque, dis-le plutôt que de l'inventer.",
    ...section('Les joueurs', [
      'Nous sommes quatre. Le jeu tourne dans le sens inverse des aiguilles d\'une montre : moi, puis le joueur de droite, le joueur d\'en face, le joueur de gauche.',
      `Donneur : ${whoLower(info.dealer, me)}. Le joueur à sa droite parle et entame en premier.`,
    ]),
    ...section('Les enchères', bids.length ? bids : ["Personne n'a encore parlé."]),
    ...section('Le contrat', contractLines(info)),
    ...section('Le chien et l\'écart', chienLines(info)),
    ...section('Les annonces', announceLines(info)),
    ...(info.phase === 'play' ? section('Les plis joués', trickLines(info)) : []),
    ...section(`Ma main (${info.hand.length} cartes)`, handLines(info.hand)),
    ...section('Ma décision', decisionLines(info)),
    ...section('Le conseil du coach', adviceLines(info, advice)),
    ...(plan ? section('Le plan de jeu du coach pour cette main', [plan.title, ...plan.plan.map((b) => `- ${b}`)]) : []),
    ...section('Ce que je te demande', [
      "1. Ta recommandation pour ce coup précis : es-tu d'accord avec le coach ? Sinon, que jouerais-tu, et pourquoi ?",
      "2. Le raisonnement d'un bon joueur ici : ce que les enchères et les cartes tombées révèlent, le compte des atouts, des bouts, des rois et des points, et ce qu'on peut en déduire sur les mains adverses.",
      '3. Les risques de chaque option sérieuse, et comment la suite de la donne pourrait se jouer.',
      '4. Un ou deux principes généraux à retenir de cette situation pour progresser.',
      'Réponds en français, de façon claire et concrète. Explique les termes techniques quand tu les utilises.',
    ]),
  ].join('\n');
}
