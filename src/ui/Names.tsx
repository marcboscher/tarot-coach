import { markNamesAsked } from '../app/settings';
import { DEFAULT_NAMES, NAME_MAX } from '../engine/seats';
import { Modal } from './Modal';

/** Two by two: you and the player across, then left and right (as they sit). */
const FIELDS: { seat: number; label: string }[] = [
  { seat: 0, label: 'Vous' },
  { seat: 2, label: 'En face' },
  { seat: 3, label: 'À gauche' },
  { seat: 1, label: 'À droite' },
];

export interface NameFieldsProps {
  names: string[];
  onChange: (names: string[]) => void;
}

/** The four name fields (Paramètres and the first-launch dialog). A blank field shows its default on the table. */
export function NameFields({ names, onChange }: NameFieldsProps) {
  return (
    <div class="names">
      {FIELDS.map(({ seat, label }) => (
        <label key={seat} class="names__field">
          <span class="names__label">{label}</span>
          <input
            type="text"
            class="names__input"
            value={names[seat]}
            placeholder={DEFAULT_NAMES[seat]}
            maxLength={NAME_MAX}
            autocomplete="off"
            spellcheck={false}
            onInput={(e) => onChange(names.map((n, i) => (i === seat ? (e.target as HTMLInputElement).value : n)))}
          />
        </label>
      ))}
    </div>
  );
}

export interface NamesDialogProps {
  names: string[];
  onChange: (names: string[]) => void;
  onClose: () => void;
}

/** Offered once, at the first launch: keep the default names or choose others. Never shown again, whatever the choice. */
export function NamesDialog({ names, onChange, onClose }: NamesDialogProps) {
  const done = () => {
    markNamesAsked();
    onClose();
  };
  return (
    <Modal
      title="Les joueurs"
      onClose={done}
      actions={
        <button type="button" class="btn btn--primary" onClick={done}>
          C'est parti
        </button>
      }
    >
      <p>Donnez un nom à chacun, ou gardez ceux-ci. Vous pourrez les changer à tout moment dans Paramètres.</p>
      <NameFields names={names} onChange={onChange} />
    </Modal>
  );
}
