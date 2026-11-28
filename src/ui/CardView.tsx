import { cardName, rankOf, suitOf, type CardId } from '../engine/cards';

export type CardSize = 'hand' | 'trick' | 'small';
export type ShowIndex = 'auto' | 'toujours' | 'jamais';

export function cardImage(c: CardId | 'back'): string {
  const file = c === 'back' ? 'back' : c;
  return `${import.meta.env.BASE_URL}cards/${file}.webp`;
}

const SUIT_SYMBOL: Record<string, string> = { S: '♠', H: '♥', D: '♦', C: '♣' };
const RANK_LETTER: Record<number, string> = { 11: 'V', 12: 'C', 13: 'D', 14: 'R' };

/** Index text: R♥, D♠, C♣, V♦, 10♦, 1♠ (ace); trumps "21"; Excuse "★". */
export function indexLabel(c: CardId): string {
  if (c === 'EX') return '★';
  const r = rankOf(c);
  const suit = suitOf(c);
  if (suit === 'T') return String(r);
  return `${RANK_LETTER[r] ?? r}${SUIT_SYMBOL[suit]}`;
}

function indexVisible(c: CardId, mode: ShowIndex): boolean {
  if (mode === 'jamais') return false;
  if (mode === 'toujours') return true;
  const suit = suitOf(c);
  return suit !== 'T' && suit !== 'E'; // trumps already carry their number
}

export interface CardViewProps {
  card: CardId;
  size: CardSize;
  dimmed?: boolean;
  selected?: boolean;
  showIndex?: ShowIndex;
  faceDown?: boolean;
  onTap?: () => void;
}

export function CardView({ card, size, dimmed, selected, showIndex = 'auto', faceDown, onTap }: CardViewProps) {
  const tappable = !!onTap;
  const classes = ['card', `card--${size}`];
  if (tappable) classes.push('card--tappable');
  if (dimmed) classes.push('card--dimmed');
  if (selected) classes.push('card--selected');

  const label = faceDown ? 'Carte face cachée' : cardName(card);
  const suit = suitOf(card);
  const red = suit === 'H' || suit === 'D';

  return (
    <div
      class={classes.join(' ')}
      role={tappable ? 'button' : undefined}
      tabIndex={tappable ? 0 : undefined}
      aria-label={label}
      aria-disabled={tappable && dimmed ? true : undefined}
      aria-pressed={tappable && selected !== undefined ? selected : undefined}
      onClick={onTap}
      onKeyDown={
        tappable
          ? (e: KeyboardEvent) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onTap?.();
              }
            }
          : undefined
      }
    >
      <img class="card__img" src={cardImage(faceDown ? 'back' : card)} alt="" draggable={false} />
      {!faceDown && indexVisible(card, showIndex) && (
        <span class={`card__index ${red ? 'card__index--red' : 'card__index--black'}`} aria-hidden="true">
          {indexLabel(card)}
        </span>
      )}
    </div>
  );
}
