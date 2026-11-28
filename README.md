# Tarot Coach

Jeu de tarot à 4 joueurs (règles FFT) contre l'ordinateur, avec un coach qui aide à progresser. Fonctionne entièrement hors ligne, sans serveur.

*English: a 4-player French Tarot game (FFT rules) against the computer, with a built-in coach. Installable as an offline PWA.*

## Jouer / installer sur iPad

1. Ouvrir le lien du jeu dans Safari.
2. Partager → « Sur l'écran d'accueil ».
3. Lancer l'icône « Tarot » : le jeu fonctionne ensuite hors ligne.

## Comment jouer

Une nouvelle partie démarre automatiquement. Touchez une carte pour la jouer ; une carte grisée peut aussi être touchée pour voir pourquoi elle n'est pas autorisée. Le menu permet d'annuler un coup, de lancer une nouvelle partie ou de consulter les règles (Menu → Annuler / Nouvelle partie / Règles).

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
