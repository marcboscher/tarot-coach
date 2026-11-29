import type { Settings as SettingsData } from '../app/settings';
import { Modal } from './Modal';
import { NameFields } from './Names';
import { SHORTCUT_HELP } from './shortcuts';

const INDEX_OPTIONS: { value: SettingsData['showIndex']; label: string }[] = [
  { value: 'auto', label: 'Cartes de couleur' },
  { value: 'toujours', label: 'Toutes les cartes' },
  { value: 'jamais', label: 'Jamais' },
];

const AFTER_TRICK_OPTIONS: { value: SettingsData['afterTrick']; label: string }[] = [
  { value: 'clic', label: 'Attendre un clic' },
  { value: 'lent', label: 'Continuer lentement' },
  { value: 'rapide', label: 'Continuer vite' },
];

const SPEED_OPTIONS: { value: number; label: string }[] = [
  { value: 1200, label: 'Lente' },
  { value: 700, label: 'Normale' },
  { value: 350, label: 'Rapide' },
];

export interface SettingsProps {
  settings: SettingsData;
  onChange: (s: SettingsData) => void;
  onClose: () => void;
}

export function Settings({ settings, onChange, onClose }: SettingsProps) {
  const set = <K extends keyof SettingsData>(k: K, v: SettingsData[K]) => onChange({ ...settings, [k]: v });
  return (
    <Modal title="Paramètres" onClose={onClose}>
      <fieldset class="field">
        <legend>Noms des joueurs</legend>
        <NameFields names={settings.names} onChange={(names) => set('names', names)} />
      </fieldset>
      <fieldset class="field">
        <legend>Index dans le coin des cartes</legend>
        <div class="segmented">
          {INDEX_OPTIONS.map((o) => (
            <label key={o.value} class={settings.showIndex === o.value ? 'is-on' : ''}>
              <input type="radio" name="showIndex" checked={settings.showIndex === o.value} onChange={() => set('showIndex', o.value)} />
              {o.label}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset class="field">
        <legend>Vitesse des joueurs</legend>
        <div class="segmented">
          {SPEED_OPTIONS.map((o) => (
            <label key={o.value} class={settings.aiSpeedMs === o.value ? 'is-on' : ''}>
              <input type="radio" name="aiSpeed" checked={settings.aiSpeedMs === o.value} onChange={() => set('aiSpeedMs', o.value)} />
              {o.label}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset class="field">
        <legend>Après chaque pli</legend>
        <div class="segmented">
          {AFTER_TRICK_OPTIONS.map((o) => (
            <label key={o.value} class={settings.afterTrick === o.value ? 'is-on' : ''}>
              <input type="radio" name="afterTrick" checked={settings.afterTrick === o.value} onChange={() => set('afterTrick', o.value)} />
              {o.label}
            </label>
          ))}
        </div>
      </fieldset>
      <label class="check">
        <input type="checkbox" checked={settings.coachLevel === 'auto'} onChange={(e) => set('coachLevel', (e.target as HTMLInputElement).checked ? 'auto' : 'conseil')} />
        Ouvrir le plan de jeu à chaque donne
      </label>
      <label class="check">
        <input type="checkbox" checked={settings.liveFlags} onChange={(e) => set('liveFlags', (e.target as HTMLInputElement).checked)} />
        Signaler aussitôt un coup contraire au conseil
      </label>
      <label class="check">
        <input type="checkbox" checked={settings.askChelem} onChange={(e) => set('askChelem', (e.target as HTMLInputElement).checked)} />
        Proposer d'annoncer un chelem
      </label>
      <p class="field__note">
        Annoncer un chelem, c'est promettre de faire tous les plis : c'est très rare, surtout quand on apprend. Désactivé, la
        question n'est pas posée et la partie continue sans annonce.
      </p>
      <section class="keys" aria-labelledby="keys-title">
        <h3 id="keys-title">Raccourcis clavier</h3>
        <dl class="keys__list">
          {SHORTCUT_HELP.map((k) => (
            <div key={k.does} class="keys__row">
              <dt>
                {k.keys.map((key, i) => (
                  <>
                    {i > 0 && ' ou '}
                    <kbd>{key}</kbd>
                  </>
                ))}
              </dt>
              <dd>{k.does}</dd>
            </div>
          ))}
        </dl>
      </section>
    </Modal>
  );
}
