import { type Review as ReviewData, itemPlace, reviewLine } from '../coach/review';
import type { RuleId } from '../rules/rulebook';
import { CoachIcon } from './CoachIcon';

export interface ReviewProps {
  review: ReviewData;
  onOpenRule: (id: RuleId) => void;
}

/** "Votre revue" in the deal summary: each decision that went against the coach, why it mattered. */
export function Review({ review, onOpenRule }: ReviewProps) {
  return (
    <section class="review" aria-label="Votre revue">
      <h3 class="review__title">
        <CoachIcon />
        Votre revue
      </h3>
      {review.items.length === 0 ? (
        <p class="review__empty">{review.summary}</p>
      ) : (
        <ol class="review__items">
          {review.items.map((item, i) => (
            <li key={i} class={item.undone ? 'is-undone' : ''}>
              <span class="review__place">{itemPlace(item)}</span>
              <p class="review__line">{reviewLine(item)}</p>
              {item.why.length > 0 && (
                <ul class="review__why">
                  {item.why.map((r, k) => (
                    <li key={k}>
                      {r.text}
                      {r.rule && (
                        <>
                          {' '}
                          <button type="button" class="btn btn--link btn--inline" onClick={() => onOpenRule(r.rule!)}>
                            Voir la règle
                          </button>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {item.cost && <p class="review__cost">{item.cost}.</p>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
