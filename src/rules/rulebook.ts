// Règles du Tarot à 4 joueurs, rédigées avec nos propres mots.
// Corps : paragraphes courts, `**gras**` et listes `- ` uniquement.

export const RULE_IDS = [
  'regle.cartes',
  'regle.donne',
  'regle.petit-sec',
  'regle.encheres',
  'regle.contrats',
  'regle.chien',
  'regle.ecart',
  'regle.fournir',
  'regle.couper',
  'regle.monter',
  'regle.defausse',
  'regle.excuse',
  'regle.poignee',
  'regle.chelem',
  'regle.petit-au-bout',
  'regle.points',
  'regle.contrat-rempli',
  'regle.score',
] as const;

export type RuleId = (typeof RULE_IDS)[number];

export interface RuleSection {
  id: RuleId;
  title: string;
  body: string;
  source: string;
}

const SOURCE = 'Règlement officiel FFT (1er juillet 2012)';

const sections: Omit<RuleSection, 'source'>[] = [
  {
    id: 'regle.cartes',
    title: 'Les cartes et leur valeur',
    body: `Le jeu compte **78 cartes** : quatre couleurs de 14 cartes (Roi, Dame, Cavalier, Valet, puis du 10 à l'As), **21 atouts** numérotés de 1 à 21, et l'**Excuse**.

Les **bouts** (oudlers) sont le Petit (l'atout 1), le 21 et l'Excuse. Ce sont les cartes les plus précieuses.

Valeur des cartes :
- Bout : 4,5 points
- Roi : 4,5 points
- Dame : 3,5 points
- Cavalier : 2,5 points
- Valet : 1,5 point
- Toute autre carte : 0,5 point

Le total du jeu est de **91 points**.`,
  },
  {
    id: 'regle.donne',
    title: 'La donne',
    body: `Les cartes sont distribuées par paquets de 3. Chaque joueur reçoit **18 cartes** et 6 cartes forment le **chien**, mis de côté face cachée.

Le joueur situé à la droite du donneur parle en premier et entame le premier pli. Le sens de jeu passe de joueur en joueur vers la droite.

Si tout le monde passe, la donne est abandonnée sans aucun score et le joueur suivant redistribue.`,
  },
  {
    id: 'regle.petit-sec',
    title: 'Petit sec',
    body: `Vous avez un **Petit sec** quand le Petit est votre seul atout et que vous n'avez pas l'Excuse.

Vous devez alors l'annoncer et montrer votre jeu : **la donne est annulée et redistribuée**, sans score.

Si le Petit sec n'est découvert qu'en cours de jeu, la donne est aussi annulée.`,
  },
  {
    id: 'regle.encheres',
    title: 'Les enchères',
    body: `Chaque joueur parle **une seule fois**, en commençant par celui qui est à la droite du donneur. Le donneur parle en dernier.

Vous pouvez passer ou annoncer un contrat. Une annonce doit être **plus forte** que la précédente.

Le joueur qui fait l'enchère la plus haute devient le **preneur**. Il joue seul contre les trois autres, les **défenseurs**.`,
  },
  {
    id: 'regle.contrats',
    title: 'Les contrats',
    body: `Du plus faible au plus fort :
- **Petite** (×1) : le chien est montré à tous, le preneur le prend en main puis fait son écart.
- **Garde** (×2) : même déroulement que la Petite, mais avec un gain (ou une perte) doublé.
- **Garde Sans le chien** (×4) : le chien reste caché et compte pour le preneur.
- **Garde Contre le chien** (×6) : le chien reste caché et compte pour les défenseurs.

Le multiplicateur s'applique au score de la donne : plus le contrat est ambitieux, plus il rapporte (ou coûte).

**Petite ou Prise ?** C'est le même contrat. Le règlement officiel de la FFT l'appelle **Prise** ; le nom traditionnel, encore très répandu autour des tables, est **Petite**. Cette application emploie « Petite ». Les autres noms (Garde, Garde Sans, Garde Contre) sont les mêmes partout.`,
  },
  {
    id: 'regle.chien',
    title: 'Le chien',
    body: `Après une Petite ou une Garde, le preneur **retourne le chien** : les 6 cartes sont visibles de tous. Il les ajoute ensuite à sa main, qui passe à 24 cartes.

Sur une Garde Sans, le chien n'est pas montré et reste à l'abri des regards : ses points reviennent au preneur, et un bout qui s'y trouve compte pour lui.

Sur une Garde Contre, le chien n'est pas montré non plus, mais ses points reviennent aux défenseurs.`,
  },
  {
    id: 'regle.ecart',
    title: "L'écart",
    body: `L'écart ne concerne que la **Petite** et la **Garde**. Le preneur écarte **6 cartes** face cachée pour revenir à 18. Ces cartes comptent dans son tas final.

Il est interdit d'écarter un **Roi** ou un **bout** (Petit, 21, Excuse).

On n'écarte un **atout** que si c'est obligatoire, c'est-à-dire quand il n'y a pas assez d'autres cartes à écarter. Dans ce cas, les atouts écartés sont **montrés** aux défenseurs.

L'écart est définitif dès que le preneur annonce qu'il a terminé, ou dès qu'une carte est jouée.`,
  },
  {
    id: 'regle.fournir',
    title: 'Fournir',
    body: `Quand une couleur est demandée, vous devez **jouer dans cette couleur** si vous en avez : c'est **fournir**.

Vous n'êtes pas obligé de jouer plus haut que les cartes déjà jouées.

Quand c'est un atout qui est demandé, vous devez fournir de l'atout (voir « Monter »).`,
  },
  {
    id: 'regle.couper',
    title: 'Couper',
    body: `Si vous n'avez plus de la couleur demandée, vous devez **couper** : jouer un atout.

Si un atout a déjà été joué dans le pli, vous devez **surcouper**, c'est-à-dire jouer un atout plus fort, si vous le pouvez.

Si vous ne pouvez pas surcouper, vous jouez un atout plus faible : c'est **pisser**.`,
  },
  {
    id: 'regle.monter',
    title: 'Monter à l\'atout',
    body: `Quand un atout est demandé, vous devez jouer un atout **plus fort** que le plus fort déjà joué dans le pli : c'est **monter**. Cette obligation s'applique **même si votre partenaire est déjà maître du pli**.

Si vous ne pouvez pas monter, vous jouez n'importe quel atout.

Si vous n'avez aucun atout, vous vous défaussez (voir « Défausse »).`,
  },
  {
    id: 'regle.defausse',
    title: 'Défausse',
    body: `Si vous n'avez ni la couleur demandée ni d'atout, vous jouez **n'importe quelle carte** : c'est la **défausse**.

Cette carte ne peut pas remporter le pli. Choisissez-la avec soin : elle renseigne vos adversaires et votre partenaire sur votre jeu.`,
  },
  {
    id: 'regle.excuse',
    title: "L'Excuse",
    body: `L'Excuse se joue **à tout moment**, à la place de la carte exigée par les règles. Elle ne remporte jamais le pli (sauf cas du chelem).

Si l'Excuse est jouée en premier, c'est la carte suivante qui fixe la couleur demandée.

Elle **reste dans le camp de son propriétaire** : il la reprend dans son tas et donne en échange une carte à 0,5 point au vainqueur du pli. Si son camp n'a encore remporté aucun pli, l'échange se fait dès que possible.

**Excuse au dernier pli** : elle change de camp et va au camp qui remporte ce pli, **sauf pendant un chelem**.`,
  },
  {
    id: 'regle.poignee',
    title: 'La poignée',
    body: `Une poignée est un groupe d'atouts que vous montrez avant de jouer votre première carte. Elle est **facultative** :
- **Simple** : 10 atouts, bonus de **20** points
- **Double** : 13 atouts, bonus de **30** points
- **Triple** : 15 atouts, bonus de **40** points

Avec plus d'atouts que le palier (11 ou 12, 14, 16, 17 ou 18), **vous choisissez lesquels montrer**, pour en montrer exactement 10, 13 ou 15.

L'**Excuse** peut remplacer un atout, mais la montrer revient à dire que vous n'avez pas d'autre atout : elle ne peut être montrée que si **tous vos atouts le sont aussi**.

Le bonus n'est **pas multiplié** par le contrat. Il revient au **camp qui gagne la donne**, quel que soit le joueur qui a montré la poignée.`,
  },
  {
    id: 'regle.chelem',
    title: 'Le chelem',
    body: `Un chelem consiste à **remporter tous les plis**. Le preneur peut l'annoncer après les enchères ; il entame alors le premier pli.

Bonus (non multipliés) :
- Annoncé et réussi : **+400**
- Non annoncé mais réussi : **+200**
- Annoncé et raté : **−200**

Si le preneur possède l'Excuse, il la joue au dernier pli et elle fait ce pli. S'il réussit sans l'Excuse, celle-ci reste aux défenseurs et vaut 4 points.

Si les défenseurs réalisent le chelem (le preneur ne gagne aucun pli), chacun reçoit **+200** en plus du score normal.`,
  },
  {
    id: 'regle.petit-au-bout',
    title: 'Petit au bout',
    body: `Si le **Petit** est joué au **dernier pli**, le camp qui remporte ce pli marque **10 × le multiplicateur** du contrat, quel que soit le résultat de la donne.

Ce bonus peut revenir au preneur comme aux défenseurs.

Pendant un chelem où le preneur garde l'Excuse pour le dernier pli, le Petit compte « au bout » s'il est joué à l'**avant-dernier** pli.`,
  },
  {
    id: 'regle.points',
    title: 'Compter les points',
    body: `À la fin de la donne, le preneur compte les points de son tas : ses plis, son écart (et le chien sur une Garde Sans).

Les cartes se comptent par paires (une figure avec une petite carte), ce qui donne toujours un total entier : aucun arrondi n'est nécessaire.

Sur une Garde Sans, les points du chien comptent pour le preneur ; sur une Garde Contre, ils comptent pour les défenseurs.

Le total du jeu est de 91 points ; les défenseurs ont donc 91 moins les points du preneur.`,
  },
  {
    id: 'regle.contrat-rempli',
    title: 'Contrat rempli ou chuté',
    body: `Le nombre de points à atteindre dépend du nombre de **bouts** dans le tas du preneur :
- **0 bout** : 56 points
- **1 bout** : 51 points
- **2 bouts** : 41 points
- **3 bouts** : 36 points

Atteindre **exactement** ce total suffit : le contrat est rempli avec un écart de 0.

Si le preneur a moins de points que ce total, le contrat est **chuté**.

L'**écart** est la différence, en valeur absolue, entre les points du preneur et ce total.`,
  },
  {
    id: 'regle.score',
    title: 'Le score',
    body: `Formule générale, par défenseur :

**(25 + écart + Petit au bout) × multiplicateur + poignée + chelem**

Lue avec les signes :
- **(25 + écart) × multiplicateur** : positif si le contrat est rempli, négatif s'il est chuté.
- **Petit au bout** : ±10 × multiplicateur, pour le camp qui le réalise (+ pour le preneur, − pour les défenseurs), **quel que soit le résultat de la donne**.
- **Poignée** : 20, 30 ou 40, non multipliée, pour le **camp qui gagne la donne** : elle joue donc contre le preneur si son contrat chute.
- **Chelem** : +400, +200 ou −200 comme indiqué plus haut, non multipliés.

Le preneur marque **3 fois** ce score, et chaque défenseur marque l'opposé : le total des scores est toujours nul.

**Exemple officiel** : Petite chutée de 7, avec une poignée simple et le Petit au bout réalisé par le preneur. Chaque défenseur reçoit 25 + 7 + 20 − 10 = **42 points** et le preneur perd **126** points.`,
  },
];

export const RULEBOOK: RuleSection[] = sections.map((s) => ({ ...s, source: SOURCE }));

const byId = new Map<RuleId, RuleSection>(RULEBOOK.map((s) => [s.id, s]));

export function rule(id: RuleId): RuleSection {
  const s = byId.get(id);
  if (!s) throw new Error(`Règle inconnue : ${id}`);
  return s;
}
