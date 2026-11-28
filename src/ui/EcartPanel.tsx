import { useState } from 'preact/hooks';
import { type CardId, cardName, isTrump } from '../engine/cards';
import { ECART_SIZE, ecartRules, validateEcart } from '../engine/ecart';
import type { Forbidden } from '../engine/legality';
import type { RuleId } from '../rules/rulebook';
import type { ShowIndex } from './CardView';
import { Hand } from './Hand';

export interface EcartPanelProps {
  /** The taker's 24 cards (hand + chien). */
  hand: CardId[];
  /** Chien cards, marked in the hand. */
  chien?: CardId[];
  onEcart: (cards: CardId[]) => void;
  onOpenRule: (id: RuleId) => void;
  showIndex: ShowIndex;
  /** The coach's suggested écart, glowing in the hand. */
  advised?: ReadonlySet<CardId>;
}

const TRUMP_NOT_NEEDED: Forbidden = {
  rule: 'regle.ecart',
  message: "Vous ne pouvez écarter un atout que si vous n'avez pas assez d'autres cartes.",
};

/** The taker builds the 6-card écart: the hand in selection mode, with each forbidden card explained. */
export function EcartPanel({ hand, chien, onEcart, onOpenRule, showIndex, advised }: EcartPanelProps) {
  const [selected, setSelected] = useState<ReadonlySet<CardId>>(new Set());
  const [note, setNote] = useState<string | null>(null);

  const { forbidden: base, trumpsRequired } = ecartRules(hand);
  const trumpsChosen = [...selected].filter(isTrump).length;
  const forbidden: Record<CardId, Forbidden> = { ...base };
  if (trumpsChosen >= trumpsRequired) {
    for (const c of hand) if (isTrump(c) && !forbidden[c] && !selected.has(c)) forbidden[c] = TRUMP_NOT_NEEDED;
  }

  const chosen = hand.filter((c) => selected.has(c));
  const check = validateEcart(hand, chosen);
  const shown = chosen.filter(isTrump);

  const toggle = (c: CardId) => {
    const next = new Set(selected);
    if (next.has(c)) next.delete(c);
    else if (next.size >= ECART_SIZE) {
      setNote('Vous avez déjà choisi 6 cartes : retirez-en une pour la remplacer.');
      return;
    } else next.add(c);
    setNote(null);
    setSelected(next);
  };

  return (
    <div class="bottom-stack">
      <div class="panel" role="group" aria-label="Écart">
        <div class="panel__text">
          <h2 class="panel__title">Votre écart</h2>
          <p>
            Choisissez {ECART_SIZE} cartes à mettre à l'écart ({selected.size}/{ECART_SIZE}).{' '}
            <button type="button" class="btn btn--link btn--inline" onClick={() => onOpenRule('regle.ecart')}>
              Voir la règle
            </button>
          </p>
          {trumpsRequired > 0 && (
            <p class="panel__hint">
              Pas assez de cartes hors atouts et Rois : vous devez écarter {trumpsRequired} atout{trumpsRequired > 1 ? 's' : ''}, montré
              {trumpsRequired > 1 ? 's' : ''} à tous.
            </p>
          )}
          {shown.length > 0 && <p class="panel__hint">Atouts écartés, montrés à tous : {shown.map(cardName).join(', ')}.</p>}
          {note && <p class="panel__hint">{note}</p>}
        </div>
        <button type="button" class="btn btn--primary" disabled={!check.ok} onClick={() => onEcart(chosen)}>
          Valider l'écart
        </button>
      </div>
      <Hand
        cards={hand}
        forbidden={forbidden}
        selected={selected}
        onToggle={toggle}
        marked={chien ? new Set(chien) : undefined}
        advised={advised}
        onOpenRule={onOpenRule}
        showIndex={showIndex}
      />
    </div>
  );
}
