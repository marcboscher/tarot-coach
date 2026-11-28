import { APP_VERSION } from '../coach/report';
import { Modal } from './Modal';

export function About({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="À propos" onClose={onClose}>
      <p>
        <strong>Tarot Coach</strong> : le Tarot à quatre joueurs pour s'entraîner seul contre l'ordinateur, entièrement hors
        ligne.
      </p>
      <h3>Cartes</h3>
      <p>
        Tarot nouveau de B.-P. Grimaud (1898). Numérisation de la Bibliothèque nationale de France (Gallica,
        ark:/12148/btv1b10510159t), diffusée via Wikimedia Commons. Domaine public.
      </p>
      <h3>Règles</h3>
      <p>Rédigées avec nos propres mots, d'après le règlement officiel de la Fédération Française de Tarot (FFT).</p>
      <h3>Police</h3>
      <p>Cormorant Garamond, sous licence SIL Open Font License.</p>
      <p>Version {APP_VERSION}</p>
    </Modal>
  );
}
