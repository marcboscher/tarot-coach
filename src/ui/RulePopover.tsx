import type { Forbidden } from '../engine/legality';
import type { RuleId } from '../rules/rulebook';

export interface RulePopoverProps {
  forbidden: Forbidden;
  onOpenRule: (id: RuleId) => void;
  onClose: () => void;
}

/** Explains why a card cannot be played (or discarded), with a link to the rule. */
export function RulePopover({ forbidden, onOpenRule, onClose }: RulePopoverProps) {
  return (
    <div class="popover-backdrop" onClick={onClose}>
      <div class="popover" role="alertdialog" aria-live="polite" onClick={(e) => e.stopPropagation()}>
        <p class="popover__msg">{forbidden.message}</p>
        <div class="popover__actions">
          <button
            type="button"
            class="btn btn--link"
            onClick={() => {
              onClose();
              onOpenRule(forbidden.rule);
            }}
          >
            Voir la règle
          </button>
          <button type="button" class="btn btn--quiet" onClick={onClose}>
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
