import type { Bid } from '../engine/game';
import { MULT, contractLabel } from '../engine/scoring';
import type { RuleId } from '../rules/rulebook';

const ORDER: Bid[] = ['passe', 'prise', 'garde', 'garde_sans', 'garde_contre'];

export function bidLabel(b: Bid): string {
  return b === 'passe' ? 'Passe' : contractLabel(b);
}

export interface BidPanelProps {
  /** Bids the player may make now (Passe always, contracts above the current highest). */
  allowed: Bid[];
  onBid: (b: Bid) => void;
  onOpenRule: (id: RuleId) => void;
}

export function BidPanel({ allowed, onBid, onOpenRule }: BidPanelProps) {
  return (
    <div class="panel" role="group" aria-label="Enchères">
      <div class="panel__text">
        <h2 class="panel__title">À vous de parler</h2>
        <p>
          Chaque annonce doit être plus forte que la précédente.{' '}
          <button type="button" class="btn btn--link btn--inline" onClick={() => onOpenRule('regle.contrats')}>
            Voir la règle
          </button>
        </p>
      </div>
      <div class="panel__buttons">
        {ORDER.map((b) => (
          <button
            key={b}
            type="button"
            class={`btn ${b === 'passe' ? '' : 'btn--primary'}`}
            disabled={!allowed.includes(b)}
            aria-label={b === 'passe' ? 'Passe' : `${bidLabel(b)} (×${MULT[b]})`}
            onClick={() => onBid(b)}
          >
            {bidLabel(b)}
            {b !== 'passe' && <span class="btn__sub">×{MULT[b]}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
