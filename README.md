# Tarot Coach

Jeu de tarot à 4 joueurs (règles FFT) contre l'ordinateur, avec un coach qui aide à progresser. Fonctionne entièrement hors ligne, sans serveur.

**Pour qui ?** Pour les joueurs qui connaissent déjà les règles de base du tarot et veulent mieux jouer : le coach explique la stratégie (enchères, écart, jeu de la carte, défense), pas les règles. Les règles complètes restent consultables dans l'application.

*English: a 4-player French Tarot game (FFT rules) against the computer, with a built-in coach. Made for players who already know the basic rules and want to improve their play. Installable as an offline PWA.*

## Jouer

https://marcboscher.github.io/tarot-coach/

## Comment jouer

Une nouvelle partie démarre automatiquement. Touchez une carte pour la jouer ; une carte grisée peut aussi être touchée pour voir pourquoi elle n'est pas autorisée. Les règles s'ouvrent depuis le bouton « Règles » de la barre du haut. Le menu permet d'annuler votre dernier coup, de voir la feuille de score, de régler les paramètres ou de lancer une nouvelle partie.

Le coach :

- **Plan de jeu** : à chaque donne, le profil de votre main et la conduite à tenir.
- **Conseil** (à côté de votre main) : le coup conseillé maintenant, avec ses raisons et ce que le coach a retenu du jeu (atouts, Rois, oudlers, couleurs ouvertes, points).
- **Dernier pli** : revoir le pli qui vient d'être ramassé ; un pli terminé reste sur la table jusqu'à « Continuer » (ou Espace / Entrée).
- Touchez une carte jouée par l'ordinateur sur la table pour l'**explication du coup** ; en fin de donne, la **revue** reprend vos décisions contraires au conseil.
- **Signaler ce conseil** copie la situation et le conseil, pour signaler un conseil qui paraît faux.

## Développement

```
npm install
npm run dev     # serveur de développement
npm test        # tests (Vitest)
npm run build   # build de production dans dist/
npm run icons   # régénère les icônes PWA et l'icône d'onglet
```

Le déploiement sur GitHub Pages est automatique à chaque push sur `main` (`.github/workflows/deploy.yml`). Chaque publication reçoit automatiquement un nouveau numéro de version (`1.0.<n° de déploiement>`, suivi du commit), affiché dans « À propos ».

## Crédits

- Cartes : B.-P. Grimaud, 1898, Bibliothèque nationale de France — Gallica (ark:/12148/btv1b10510159t), via Wikimedia Commons, domaine public.
- Règles d'après le règlement officiel de la FFT, reformulées.
- Polices : Playfair Display et EB Garamond, SIL Open Font License.

## Licence

© 2026 Marc Boscher. Le code est sous licence [MIT](LICENSE). Les images des cartes (domaine public) et les polices (OFL) gardent leur propre licence.

*English: code © 2026 Marc Boscher, MIT-licensed; card images are public domain and the fonts are under the OFL.*
