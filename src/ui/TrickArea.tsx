import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { MoveExplanation } from '../coach/coach';
import type { CardId } from '../engine/cards';
import type { Played } from '../engine/legality';
import { type RuleId, rule } from '../rules/rulebook';
import { CardView, type ShowIndex } from './CardView';
import { flyFrom, takeLaunch } from './flight';
import { useDialog } from './useDialog';

/** Screen position of each seat: 0 bottom (you), 1 right, 2 top, 3 left. */
export const SEAT_POS = ['bottom', 'right', 'top', 'left'] as const;

export interface TrickAreaProps {
  cards: Played[];
  /** Winner of a completed trick being shown; null while the trick is in progress. */
  winner: number | null;
  /** The completed trick is moving to its winner. */
  sweeping: boolean;
  /** Chien shown face up in the centre (Prise/Garde), instead of a trick. */
  chien?: CardId[] | null;
  /** Caption above the chien (default "Le chien"). */
  chienLabel?: string;
  showIndex: ShowIndex;
  /** Tap on a completed trick: collect it now. */
  onTap?: () => void;
  /** Tap on a card a computer seat played: explain it. */
  onCardTap?: (seat: number) => void;
}

export function TrickArea({ cards, winner, sweeping, chien, chienLabel, showIndex, onTap, onCardTap }: TrickAreaProps) {
  if (chien && chien.length) {
    return (
      <div class="chien" aria-label="Le chien">
        <p class="chien__label">{chienLabel ?? 'Le chien'}</p>
        <div class="chien__cards">
          {chien.map((c) => (
            <CardView key={c} card={c} size="trick" showIndex={showIndex} />
          ))}
        </div>
      </div>
    );
  }
  const cls = ['trick'];
  if (winner !== null) cls.push('trick--done');
  if (sweeping && winner !== null) cls.push(`trick--sweep-${SEAT_POS[winner]}`);
  return (
    <div class={cls.join(' ')} onClick={winner !== null ? onTap : undefined} aria-label="Pli en cours">
      {cards.map((p) => (
        <TrickSlot key={p.card} played={p} winner={p.seat === winner} showIndex={showIndex} onCardTap={p.seat !== 0 ? onCardTap : undefined} />
      ))}
    </div>
  );
}

function TrickSlot({ played, winner, showIndex, onCardTap }: { played: Played; winner: boolean; showIndex: ShowIndex; onCardTap?: (seat: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [flown, setFlown] = useState(false);
  // The human's card flies in from where it was in the hand (the others slide in from their seat, in CSS).
  useLayoutEffect(() => {
    const from = played.seat === 0 ? takeLaunch(played.card) : null;
    if (from && ref.current && flyFrom(ref.current, from)) setFlown(true);
  }, []);
  return (
    <div
      ref={ref}
      class={`trick__slot trick__slot--${SEAT_POS[played.seat]}${winner ? ' trick__slot--winner' : ''}${flown ? ' trick__slot--flown' : ''}`}
      onClick={onCardTap ? (e) => e.stopPropagation() : undefined}
    >
      <CardView card={played.card} size="trick" showIndex={showIndex} onTap={onCardTap ? () => onCardTap(played.seat) : undefined} />
    </div>
  );
}

export interface ExplainPopoverProps {
  explanation: MoveExplanation;
  onOpenRule: (id: RuleId) => void;
  onClose: () => void;
}

/** Why a computer seat played its card (public information only). */
export function ExplainPopover({ explanation, onOpenRule, onClose }: ExplainPopoverProps) {
  const ref = useDialog<HTMLDivElement>(onClose);
  const rules = [...new Set(explanation.reasons.flatMap((r) => (r.rule ? [r.rule] : [])))];
  return (
    <div class="popover-backdrop" onClick={onClose}>
      <div ref={ref} tabIndex={-1} class="popover" role="dialog" aria-modal="true" aria-label="Pourquoi cette carte" onClick={(e) => e.stopPropagation()}>
        <p class="popover__msg">{explanation.text}</p>
        <div class="popover__actions">
          {rules.map((id) => (
            <button
              key={id}
              type="button"
              class="btn btn--link"
              onClick={() => {
                onClose();
                onOpenRule(id);
              }}
            >
              {rule(id).title}
            </button>
          ))}
          <button type="button" class="btn btn--quiet" onClick={onClose}>
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
