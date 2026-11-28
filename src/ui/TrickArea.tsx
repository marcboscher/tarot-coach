import type { CardId } from '../engine/cards';
import type { Played } from '../engine/legality';
import { CardView, type ShowIndex } from './CardView';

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
}

export function TrickArea({ cards, winner, sweeping, chien, chienLabel, showIndex, onTap }: TrickAreaProps) {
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
        <div key={p.card} class={`trick__slot trick__slot--${SEAT_POS[p.seat]}${p.seat === winner ? ' trick__slot--winner' : ''}`}>
          <CardView card={p.card} size="trick" showIndex={showIndex} />
        </div>
      ))}
    </div>
  );
}
