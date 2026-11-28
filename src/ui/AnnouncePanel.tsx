import { useState } from 'preact/hooks';
import { type CardId, isTrump } from '../engine/cards';
import type { Forbidden } from '../engine/legality';
import { POIGNEE, type PoigneeSize, availablePoignees, defaultPoigneeSelection, validatePoignee } from '../engine/poignee';
import type { RuleId } from '../rules/rulebook';
import type { ShowIndex } from './CardView';
import { Hand } from './Hand';

const SIZE_LABEL: Record<PoigneeSize, string> = { simple: 'Simple', double: 'Double', triple: 'Triple' };

const NOT_A_TRUMP: Forbidden = {
  rule: 'regle.poignee',
  message: "Une poignée ne se compose que d'atouts (et de l'Excuse s'il vous manque un atout).",
};

export type AnnouncePanelProps =
  | {
      kind: 'poignee';
      hand: CardId[];
      onPoignee: (cards: CardId[] | null) => void;
      onOpenRule: (id: RuleId) => void;
      showIndex: ShowIndex;
      /** The coach's suggested poignée cards, glowing in the hand. */
      advised?: ReadonlySet<CardId>;
    }
  | { kind: 'chelem'; onChelem: (announce: boolean) => void; onOpenRule: (id: RuleId) => void };

export function AnnouncePanel(props: AnnouncePanelProps) {
  return props.kind === 'poignee' ? <PoigneePrompt {...props} /> : <ChelemPrompt {...props} />;
}

function ChelemPrompt({ onChelem, onOpenRule }: Extract<AnnouncePanelProps, { kind: 'chelem' }>) {
  return (
    <div class="panel" role="group" aria-label="Chelem">
      <div class="panel__text">
        <h2 class="panel__title">Annoncer un chelem ?</h2>
        <p>
          Vous vous engagez à faire tous les plis : +400 si réussi, −200 sinon. Vous entamerez le premier pli.{' '}
          <button type="button" class="btn btn--link btn--inline" onClick={() => onOpenRule('regle.chelem')}>
            Voir la règle
          </button>
        </p>
      </div>
      <div class="panel__buttons">
        <button type="button" class="btn btn--primary" onClick={() => onChelem(false)}>
          Pas de chelem
        </button>
        <button type="button" class="btn" onClick={() => onChelem(true)}>
          Annoncer le chelem
        </button>
      </div>
    </div>
  );
}

function PoigneePrompt({ hand, onPoignee, onOpenRule, showIndex, advised }: Extract<AnnouncePanelProps, { kind: 'poignee' }>) {
  const sizes = availablePoignees(hand);
  const [size, setSize] = useState<PoigneeSize>(sizes[0]);
  const [selected, setSelected] = useState<ReadonlySet<CardId>>(() => new Set(defaultPoigneeSelection(hand, sizes[0])));

  const choose = (s: PoigneeSize) => {
    setSize(s);
    setSelected(new Set(defaultPoigneeSelection(hand, s)));
  };
  const toggle = (c: CardId) => {
    const next = new Set(selected);
    if (next.has(c)) next.delete(c);
    else next.add(c);
    setSelected(next);
  };

  const shown = hand.filter((c) => selected.has(c));
  const check = validatePoignee(hand, shown);
  const target = POIGNEE[size].trumps;
  const forbidden: Record<CardId, Forbidden> = {};
  for (const c of hand) if (!isTrump(c) && c !== 'EX') forbidden[c] = NOT_A_TRUMP;

  return (
    <div class="bottom-stack">
      <div class="panel" role="group" aria-label="Poignée">
        <div class="panel__text">
          <h2 class="panel__title">Annoncer une poignée ?</h2>
          <p>
            Montrez {target} atouts avant de jouer votre première carte ({shown.length}/{target}). Touchez un atout pour l'ajouter
            ou le retirer.{' '}
            <button type="button" class="btn btn--link btn--inline" onClick={() => onOpenRule('regle.poignee')}>
              Voir la règle
            </button>
          </p>
          {sizes.length > 1 && (
            <div class="panel__buttons panel__buttons--small" role="radiogroup" aria-label="Taille de la poignée">
              {sizes.map((s) => (
                <button key={s} type="button" role="radio" aria-checked={s === size} class={`btn ${s === size ? 'btn--on' : ''}`} onClick={() => choose(s)}>
                  {SIZE_LABEL[s]} ({POIGNEE[s].trumps})
                </button>
              ))}
            </div>
          )}
          {!check.ok && check.error && shown.length > 0 && <p class="panel__hint">{check.error}</p>}
        </div>
        <div class="panel__buttons">
          <button type="button" class="btn btn--primary" disabled={!check.ok} onClick={() => onPoignee(shown)}>
            Annoncer la poignée {check.size ? SIZE_LABEL[check.size].toLowerCase() : ''}
          </button>
          <button type="button" class="btn" onClick={() => onPoignee(null)}>
            Ne pas annoncer
          </button>
        </div>
      </div>
      <Hand cards={hand} forbidden={forbidden} selected={selected} onToggle={toggle} advised={advised} onOpenRule={onOpenRule} showIndex={showIndex} />
    </div>
  );
}
