import { APP_VERSION } from '../app/version';
import { Modal } from './Modal';

export const REPO_URL = 'https://github.com/marcboscher/tarot-coach';

export function About({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="À propos" onClose={onClose}>
      <p>
        <strong>Tarot Coach</strong> : le Tarot à quatre joueurs pour s'entraîner seul contre l'ordinateur, entièrement hors
        ligne.
      </p>
      <p>
        Il s'adresse aux joueurs qui connaissent déjà les règles de base et veulent progresser : le coach explique la
        stratégie (enchères, écart, jeu de la carte, défense), pas les règles. Les règles complètes restent disponibles
        dans « Règles ».
      </p>
      <h3>Cartes</h3>
      <p>
        Tarot nouveau de B.-P. Grimaud (1898). Numérisation de la Bibliothèque nationale de France (Gallica,
        ark:/12148/btv1b10510159t), diffusée via Wikimedia Commons. Domaine public.
      </p>
      <h3>Règles</h3>
      <p>Rédigées avec nos propres mots, d'après le règlement officiel de la Fédération Française de Tarot (FFT).</p>
      <h3>Polices</h3>
      <p>Playfair Display et EB Garamond, sous licence SIL Open Font License.</p>
      <h3>Logos</h3>
      <p>
        Logos de ChatGPT, Gemini et Claude d'après LobeHub Icons (licence MIT), pour les liens vers ces services ; les marques appartiennent à leurs
        propriétaires.
      </p>
      <h3>Licence</h3>
      <p>
        © 2026 Marc Boscher. Code sous licence MIT ; les cartes (domaine public) et les polices (OFL) gardent leur propre licence.
      </p>
      <p>
        <a href={REPO_URL} target="_blank" rel="noopener noreferrer">
          Code source sur GitHub
        </a>
      </p>
      <p>Version {APP_VERSION}</p>
    </Modal>
  );
}
