# Tarot Coach

Jeu de tarot à 4 joueurs (règles FFT) contre l'ordinateur, avec un coach qui aide à progresser. Fonctionne entièrement hors ligne, sans serveur.

*English: a 4-player French Tarot game (FFT rules) against the computer, with a built-in coach. Installable as an offline PWA.*

## Jouer / installer sur iPad

1. Ouvrir le lien du jeu dans Safari.
2. Partager → « Sur l'écran d'accueil ».
3. Lancer l'icône « Tarot » : le jeu fonctionne ensuite hors ligne.

## Comment jouer

Une nouvelle partie démarre automatiquement. Touchez une carte pour la jouer ; une carte grisée peut aussi être touchée pour voir pourquoi elle n'est pas autorisée. Les règles s'ouvrent depuis le bouton « Règles » de la barre du haut. Le menu permet d'annuler votre dernier coup, de voir la feuille de score, de régler les paramètres ou de lancer une nouvelle partie.

Le coach :

- **Plan de jeu** : à chaque donne, le profil de votre main et la conduite à tenir ; le **Guide des enchères** aide à choisir son enchère.
- **Conseil** (barre du haut) : le coup conseillé maintenant, avec ses raisons et ce que le coach a retenu du jeu (atouts, Rois, oudlers, points).
- Touchez une carte jouée par l'ordinateur sur la table pour l'**explication du coup** ; en fin de donne, la **revue** reprend vos décisions contraires au conseil.
- **Signaler ce conseil** copie la situation et le conseil, pour signaler un conseil qui paraît faux.

## Développement

```
npm install
npm run dev     # serveur de développement
npm test        # tests (Vitest)
npm run build   # build de production dans dist/
npm run icons   # régénère les icônes PWA depuis la carte de l'Excuse
```

Le déploiement sur GitHub Pages est automatique à chaque push sur `main` (`.github/workflows/deploy.yml`).

## Crédits

- Cartes : B.-P. Grimaud, 1898, Bibliothèque nationale de France — Gallica (ark:/12148/btv1b10510159t), via Wikimedia Commons, domaine public.
- Règles d'après le règlement officiel de la FFT, reformulées.
