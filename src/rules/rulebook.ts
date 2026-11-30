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
    body: `Le jeu compte **78 cartes** :
- **4 couleurs** (Pique, Cœur, Carreau, Trèfle) de 14 cartes chacune. De la plus forte à la plus faible : Roi, Dame, Cavalier, Valet, puis 10, 9, 8… jusqu'à l'As, qui vaut 1. Le Roi, la Dame, le Cavalier et le Valet sont les **figures**.
- **21 atouts**, numérotés de 1 à 21. Un atout bat n'importe quelle carte de couleur. Entre deux atouts, le plus grand numéro gagne.
- L'**Excuse**, une carte à part (voir « L'Excuse »).

Les **bouts** sont trois cartes spéciales : le **Petit** (l'atout 1), le **21** et l'**Excuse**. On les appelle aussi « oudlers ». Ils valent cher. Surtout, plus le preneur en a à la fin, moins il lui faut de points pour gagner (voir « Contrat rempli ou chuté »).

Valeur des cartes :
- Bout : 4,5 points
- Roi : 4,5 points
- Dame : 3,5 points
- Cavalier : 2,5 points
- Valet : 1,5 point
- Toute autre carte : 0,5 point

Le total du jeu est de **91 points**.

**Exemple :** le compte est bon. 3 bouts (13,5) + 4 Rois (18) + 4 Dames (14) + 4 Cavaliers (10) + 4 Valets (6) + les 59 autres cartes (29,5) = 91.`,
  },
  {
    id: 'regle.donne',
    title: 'La donne',
    body: `Une **donne** est une manche complète : on distribue, on joue toutes les cartes, on compte les points.

Le donneur distribue les cartes 3 par 3. Chaque joueur reçoit **18 cartes**. Les 6 cartes restantes forment le **chien**, posé face cachée.

On joue en tournant vers la droite : après vous, c'est au joueur assis à votre droite.

Un **pli**, c'est un tour de table : chacun pose une carte, et la plus forte ramasse les quatre. **Entamer**, c'est poser la première carte d'un pli.

Le joueur assis à la droite du donneur parle en premier pendant les enchères. C'est aussi lui qui entame le premier pli.

Si tout le monde passe (personne ne veut prendre), la donne est abandonnée. Personne ne marque de points et le joueur suivant redistribue.

**Exemple :** vous êtes le donneur. Le joueur à votre droite parle en premier, puis celui d'en face, puis celui à votre gauche. Vous parlez en dernier.`,
  },
  {
    id: 'regle.petit-sec',
    title: 'Le Petit sec',
    body: `Vous avez un **Petit sec** quand le Petit est votre **seul atout** et que vous n'avez **pas l'Excuse**.

Vous devez alors l'annoncer et montrer votre jeu. **La donne est annulée et redistribuée**. Personne ne marque de points.

Si le Petit sec n'est découvert qu'en cours de jeu, la donne est annulée aussi.

**Exemples :**
- Vous avez le Petit, aucun autre atout et pas l'Excuse : c'est un Petit sec, la donne est annulée.
- Vous avez le Petit, aucun autre atout, mais aussi l'Excuse : ce n'est pas un Petit sec, la donne se joue.
- Vous avez le Petit et le 7 d'atout : ce n'est pas un Petit sec non plus.`,
  },
  {
    id: 'regle.encheres',
    title: 'Les enchères',
    body: `Les enchères désignent le **preneur**. Le preneur joue seul contre les trois autres joueurs, les **défenseurs**. Les défenseurs font équipe, mais seulement pour cette donne.

Chaque joueur parle **une seule fois**. Le joueur assis à la droite du donneur commence. Le donneur parle en dernier.

À votre tour, vous avez deux choix :
- **passer**, c'est-à-dire ne pas prendre ;
- annoncer un **contrat** (voir « Les contrats »). Votre annonce doit être **plus forte** que celles déjà faites.

Le joueur qui a fait l'annonce la plus forte devient le preneur.

**Exemple :** vous êtes le donneur. Le joueur à votre droite passe. Le suivant annonce une Petite. Le troisième annonce une Garde, qui est plus forte. À vous : vous pouvez passer, ou annoncer une Garde Sans ou une Garde Contre. Vous ne pouvez plus annoncer une Petite ni une Garde. Si vous passez, le troisième joueur est le preneur, avec sa Garde.`,
  },
  {
    id: 'regle.contrats',
    title: 'Les contrats',
    body: `Le contrat fixe deux choses : ce que devient le chien, et par combien le score est multiplié.

Du plus faible au plus fort :
- **Petite** (×1) : le chien est montré à tous. Le preneur le prend en main, puis met 6 cartes de côté : c'est l'écart.
- **Garde** (×2) : même déroulement que la Petite, mais le gain ou la perte est doublé.
- **Garde Sans le chien** (×4) : le chien reste caché. Ses points comptent pour le preneur.
- **Garde Contre le chien** (×6) : le chien reste caché. Ses points comptent pour les défenseurs.

Le multiplicateur s'applique au score de la donne. Plus le contrat est fort, plus il rapporte s'il réussit, et plus il coûte s'il échoue.

**Exemple :** un contrat réussi avec 5 points d'avance vaut 25 + 5 = 30 points en Petite. Le même résultat vaut 60 en Garde, 120 en Garde Sans et 180 en Garde Contre. Raté de 5 points, il coûte exactement autant.

**Petite ou Prise ?** C'est le même contrat. Le règlement officiel de la FFT l'appelle **Prise** ; le nom traditionnel, encore très répandu autour des tables, est **Petite**. Cette application emploie « Petite ». Les autres noms (Garde, Garde Sans, Garde Contre) sont les mêmes partout.`,
  },
  {
    id: 'regle.chien',
    title: 'Le chien',
    body: `Le chien, ce sont les 6 cartes mises de côté pendant la donne. Ce qu'il devient dépend du contrat :
- **Petite ou Garde** : le preneur **retourne le chien**. Tout le monde voit les 6 cartes. Il les ajoute ensuite à sa main, qui passe de 18 à 24 cartes.
- **Garde Sans** : personne ne voit le chien. Ses points reviennent au preneur. Un bout qui s'y trouve compte aussi pour lui.
- **Garde Contre** : personne ne voit le chien non plus. Ses points reviennent aux défenseurs.

**Exemple :** le preneur joue une Garde Sans. À la fin de la donne, on retourne le chien : le 21, le Roi de Trèfle et 4 petites cartes. Le preneur ajoute 4,5 + 4,5 + 4 × 0,5 = 11 points à son total. Il compte aussi un bout de plus.`,
  },
  {
    id: 'regle.ecart',
    title: "L'écart",
    body: `L'écart ne concerne que la **Petite** et la **Garde**. Avec le chien, le preneur a 24 cartes. Il en met **6** de côté, face cachée, pour revenir à 18. Ces 6 cartes forment l'**écart**. Leurs points comptent pour lui à la fin.

Il est interdit d'écarter :
- un **Roi** ;
- un **bout** (Petit, 21, Excuse).

On n'écarte un **atout** que si c'est obligatoire, c'est-à-dire quand il n'y a pas assez d'autres cartes à écarter. Dans ce cas, les atouts écartés sont **montrés** aux défenseurs.

L'écart est définitif dès que le preneur annonce qu'il a terminé, ou dès qu'une carte est jouée.

**Exemples :**
- Vos seuls Carreaux sont la Dame et le 4. Vous pouvez les écarter tous les deux. Les 3,5 points de la Dame sont à l'abri, et vous n'avez plus de Carreau en main.
- Vos 24 cartes : 15 atouts, 3 Rois, l'Excuse et 5 autres cartes. Seules ces 5 cartes peuvent être écartées, et il en faut 6. Vous écartez donc aussi un atout (ni le Petit ni le 21) et vous le montrez aux défenseurs.`,
  },
  {
    id: 'regle.fournir',
    title: 'Fournir',
    body: `La première carte d'un pli fixe la **couleur demandée**.

Si vous avez des cartes de cette couleur, vous devez en jouer une : c'est **fournir**.

Vous choisissez laquelle. Vous n'êtes pas obligé de jouer plus haut que les cartes déjà jouées.

Quand c'est un atout qui est demandé, vous devez fournir de l'atout (voir « Monter à l'atout »).

**Exemple :** le joueur avant vous entame le 3 de Cœur. Vous avez le 7 et le Roi de Cœur. Vous devez jouer l'un des deux, celui que vous voulez. Vous ne pouvez jouer ni un atout ni une autre couleur.`,
  },
  {
    id: 'regle.couper',
    title: 'Couper',
    body: `Si vous n'avez plus de la couleur demandée, vous devez **couper** : jouer un atout.

Si un atout a déjà été joué dans le pli, vous devez **surcouper** si vous le pouvez : jouer un atout plus fort.

Si vous ne pouvez pas surcouper, vous jouez quand même un atout, plus faible : c'est **pisser** (on dit aussi sous-couper). Cet atout ne gagnera pas le pli, mais la règle l'impose.

Ces obligations s'appliquent même si un joueur de votre camp est déjà en train de gagner le pli.

**Exemples :**
- Un joueur entame le Roi de Trèfle. Vous n'avez plus de Trèfle, mais vous avez le 4 et le 12 d'atout. Vous devez couper, avec celui des deux que vous voulez.
- Même pli, mais le joueur avant vous a déjà coupé avec le 9 d'atout. Vous devez surcouper : le 12 est obligatoire, le 4 est interdit.
- Même pli, mais il a coupé avec le 15. Vous ne pouvez pas surcouper : vous jouez le 4 ou le 12, au choix.`,
  },
  {
    id: 'regle.monter',
    title: 'Monter à l\'atout',
    body: `Quand un atout est demandé, vous devez jouer un atout **plus fort** que le plus fort déjà joué dans le pli : c'est **monter**.

Cette obligation s'applique **même si un joueur de votre camp est déjà maître du pli**, c'est-à-dire en train de le gagner.

Si vous ne pouvez pas monter, vous jouez n'importe quel atout.

Si vous n'avez aucun atout, vous vous défaussez (voir « Se défausser »).

**Exemples :**
- Un joueur entame le 8 d'atout, le suivant joue le 14. Vous avez le 5, le 11, le 17 et le 20. Vous devez jouer le 17 ou le 20. Le 5 et le 11 sont interdits.
- Même pli, mais vous n'avez que le 5 et le 11. Vous ne pouvez pas monter : vous jouez l'un ou l'autre.`,
  },
  {
    id: 'regle.defausse',
    title: 'Se défausser',
    body: `Si vous n'avez ni la couleur demandée ni d'atout, vous jouez **n'importe quelle carte** : c'est la **défausse**.

Cette carte ne peut pas remporter le pli, même si c'est un Roi.

Choisissez-la avec soin. Ses points vont au camp qui gagne le pli. Elle renseigne aussi les autres joueurs sur votre jeu.

**Exemple :** un joueur entame le 10 de Pique. Vous n'avez ni Pique ni atout. Vous jouez la carte de votre choix, par exemple la Dame de Carreau. Elle ne gagne pas le pli, et ses 3,5 points vont à celui qui le ramasse. C'est une bonne idée si le pli revient à votre camp, un cadeau s'il revient à l'adversaire.`,
  },
  {
    id: 'regle.excuse',
    title: "L'Excuse",
    body: `L'Excuse se joue **à tout moment**, à la place de la carte exigée par les règles. Elle vous « excuse » de fournir, de couper ou de monter.

Elle ne remporte jamais le pli (sauf pendant un chelem, voir « Le chelem »).

Si l'Excuse est jouée en premier, c'est la carte suivante qui fixe la couleur demandée.

Elle **reste dans le camp de son propriétaire**. Après le pli, il la reprend dans son tas et donne en échange une carte à 0,5 point au vainqueur du pli. Si son camp n'a encore remporté aucun pli, l'échange se fait dès que possible.

**Excuse au dernier pli** : elle change de camp et va au camp qui remporte ce pli. **Exception** : le preneur qui a gagné tous les plis précédents (ou annoncé le chelem) peut finir par l'Excuse. Elle remporte alors ce dernier pli et reste à lui (voir « Le chelem »).

**Exemple :** vous êtes défenseur. Le preneur entame le Roi de Cœur. Votre seul Cœur est la Dame : sans l'Excuse, vous devriez la lui donner. Vous jouez l'Excuse à la place. Le preneur gagne le pli, mais vous reprenez l'Excuse (4,5 points) et vous lui donnez une carte à 0,5 point. Votre camp garde donc 4 points, et vous avez sauvé votre Dame.`,
  },
  {
    id: 'regle.poignee',
    title: 'La poignée',
    body: `Une poignée, c'est un grand nombre d'atouts dans une seule main. Vous pouvez la montrer aux autres joueurs juste avant de jouer votre première carte. Elle est **facultative** :
- **Simple** : 10 atouts, bonus de **20** points
- **Double** : 13 atouts, bonus de **30** points
- **Triple** : 15 atouts, bonus de **40** points

Vous montrez exactement 10, 13 ou 15 atouts. Avec plus d'atouts que le palier (11 ou 12, 14, 16, 17 ou 18), **vous choisissez lesquels montrer**.

L'**Excuse** peut remplacer un atout. Mais la montrer revient à dire que vous n'avez pas d'autre atout : elle ne peut être montrée que si **tous vos atouts le sont aussi**.

Le bonus n'est **pas multiplié** par le contrat. Il revient au **camp qui gagne la donne**, quel que soit le joueur qui a montré la poignée. Montrer une poignée est donc un risque si vous perdez.

**Exemples :**
- Vous avez 11 atouts. Vous pouvez annoncer une poignée simple : vous en montrez 10 et vous choisissez celui qui reste caché.
- Vous avez 9 atouts et l'Excuse. Vous pouvez annoncer une poignée simple en montrant vos 9 atouts et l'Excuse.
- Vous avez 10 atouts et l'Excuse. Vous montrez vos 10 atouts. Vous ne pouvez pas remplacer l'un d'eux par l'Excuse.
- Le preneur montre une poignée simple, puis chute. Les 20 points vont aux défenseurs : chaque défenseur marque 20 points de plus, et le preneur en perd 60.`,
  },
  {
    id: 'regle.chelem',
    title: 'Le chelem',
    body: `Faire un chelem, c'est **remporter tous les plis** de la donne. Le preneur peut l'annoncer après les enchères. Il entame alors le premier pli, à la place du joueur assis à la droite du donneur.

Bonus (non multipliés par le contrat) :
- Annoncé et réussi : **+400**
- Non annoncé mais réussi : **+200**
- Annoncé et raté : **−200**

Si le preneur possède l'Excuse, il la joue au dernier pli et elle fait ce pli. S'il réussit sans l'Excuse, celle-ci reste aux défenseurs et vaut 4 points.

Si les défenseurs réalisent le chelem (le preneur ne gagne aucun pli), chacun reçoit **+200** en plus du score normal.

**Exemple :** vous prenez une Garde, vous annoncez le chelem et vous gagnez les 18 plis, avec les 3 bouts, sans poignée ni Petit au bout. Vous avez 91 points pour 36 demandés, soit 55 de plus. Le contrat vaut (25 + 55) × 2 = 160. Avec le chelem : 160 + 400 = 560. Chaque défenseur perd 560 points et vous en gagnez 3 × 560 = 1 680.`,
  },
  {
    id: 'regle.petit-au-bout',
    title: 'Le Petit au bout',
    body: `« Au bout » veut dire : au dernier pli.

Si le **Petit** est joué au **dernier pli**, le camp qui remporte ce pli marque **10 × le multiplicateur** du contrat. Ce bonus compte quel que soit le résultat de la donne.

Il peut revenir au preneur comme aux défenseurs. Ce qui compte, c'est qui gagne le pli, pas qui a joué le Petit.

Pendant un chelem où le preneur garde l'Excuse pour le dernier pli, le Petit compte « au bout » s'il est joué à l'**avant-dernier** pli.

**Exemples :**
- Le preneur joue une Garde. Au dernier pli, il joue le Petit et plus personne n'a d'atout : il gagne le pli. Le bonus est de 10 × 2 = 20 points pour lui.
- Le preneur joue une Petite. Au dernier pli, il entame le Petit, mais un défenseur a encore le 6 d'atout. Ce défenseur doit le jouer et gagne le pli. Le bonus est de 10 × 1 = 10 points pour les défenseurs.`,
  },
  {
    id: 'regle.points',
    title: 'Compter les points',
    body: `À la fin de la donne, le preneur compte les points de son tas :
- les cartes des plis qu'il a gagnés ;
- son écart, sur une Petite ou une Garde ;
- le chien, sur une Garde Sans.

Sur une Garde Contre, les points du chien comptent pour les défenseurs.

Pour aller vite, on compte les cartes par paires : une figure ou un bout avec une petite carte.
- Bout ou Roi + petite carte : 5 points
- Dame + petite carte : 4 points
- Cavalier + petite carte : 3 points
- Valet + petite carte : 2 points
- Deux petites cartes : 1 point

Le total est toujours un nombre entier : aucun arrondi n'est nécessaire.

Le total du jeu est de 91 points. Les défenseurs ont donc 91 moins les points du preneur.

**Exemple :** le tas du preneur contient 2 bouts, 3 Rois, 2 Dames, 1 Cavalier, 3 Valets et 35 petites cartes. Par paires : 5 × 5 = 25 pour les bouts et les Rois, 2 × 4 = 8 pour les Dames, 3 pour le Cavalier, 3 × 2 = 6 pour les Valets. Il reste 24 petites cartes, soit 12 paires : 12 points. Total : 25 + 8 + 3 + 6 + 12 = 54 points. Les défenseurs en ont 91 − 54 = 37.`,
  },
  {
    id: 'regle.contrat-rempli',
    title: 'Contrat rempli ou chuté',
    body: `Le nombre de points à atteindre dépend du nombre de **bouts** dans le tas du preneur. Plus il a de bouts, moins il lui faut de points :
- **0 bout** : 56 points
- **1 bout** : 51 points
- **2 bouts** : 41 points
- **3 bouts** : 36 points

Si le preneur atteint ce total, le contrat est **rempli**. Atteindre **exactement** ce total suffit.

S'il a moins de points que ce total, le contrat est **chuté**.

La différence entre les points du preneur et ce total s'appelle aussi l'**écart**. Elle est toujours comptée en positif et sert à calculer le score. Ne la confondez pas avec les 6 cartes écartées.

**Exemples :**
- 2 bouts et 54 points : il fallait 41. Contrat rempli de 13.
- 1 bout et 48 points : il fallait 51. Contrat chuté de 3.
- 3 bouts et 36 points : il fallait 36. Contrat rempli, avec un écart de 0.
- Aucun bout et 55 points : il fallait 56. Contrat chuté de 1.`,
  },
  {
    id: 'regle.score',
    title: 'Le score',
    body: `On calcule d'abord ce que le preneur gagne ou perd face à **un** défenseur :

**(25 + écart + Petit au bout) × multiplicateur + poignée + chelem**

Chaque partie a son signe :
- **(25 + écart) × multiplicateur** : positif si le contrat est rempli, négatif s'il est chuté. L'écart est ici la différence de points (voir « Contrat rempli ou chuté »).
- **Petit au bout** : ±10 × multiplicateur, pour le camp qui le réalise (+ pour le preneur, − pour les défenseurs), **quel que soit le résultat de la donne**.
- **Poignée** : 20, 30 ou 40, non multipliée, pour le **camp qui gagne la donne**. Elle joue donc contre le preneur si son contrat chute.
- **Chelem** : +400, +200 ou −200 (voir « Le chelem »), non multipliés.

Le preneur marque **3 fois** ce score, une fois par défenseur. Chaque défenseur marque l'opposé. Le total des quatre scores est toujours nul.

**Exemples :**
- Garde remplie de 13, sans bonus : (25 + 13) × 2 = 76. Le preneur marque 3 × 76 = +228 et chaque défenseur −76.
- Petite chutée de 7, avec une poignée simple et le Petit au bout réalisé par le preneur (exemple du règlement officiel). Chaque défenseur reçoit 25 + 7 + 20 − 10 = **42 points** et le preneur perd 3 × 42 = **126** points.
- Garde Sans chutée de 3, avec le Petit au bout réalisé par les défenseurs. Chaque défenseur reçoit (25 + 3 + 10) × 4 = **152 points** et le preneur perd 3 × 152 = **456** points.`,
  },
];

export const RULEBOOK: RuleSection[] = sections.map((s) => ({ ...s, source: SOURCE }));

const byId = new Map<RuleId, RuleSection>(RULEBOOK.map((s) => [s.id, s]));

export function rule(id: RuleId): RuleSection {
  const s = byId.get(id);
  if (!s) throw new Error(`Règle inconnue : ${id}`);
  return s;
}
