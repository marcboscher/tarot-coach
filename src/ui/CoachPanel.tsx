import type { HandPlan } from '../coach/coach';
import { type RuleId, rule } from '../rules/rulebook';
import { useDialog } from './useDialog';

export interface CoachPanelProps {
  plan: HandPlan;
  onClose: () => void;
  onOpenRule: (id: RuleId) => void;
}

/** Slide-over on ivory paper: the coach's game plan for this hand. */
export function CoachPanel({ plan, onClose, onOpenRule }: CoachPanelProps) {
  const ref = useDialog<HTMLDivElement>(onClose);
  const rules = [...new Set(plan.reasons.flatMap((r) => (r.rule ? [r.rule] : [])))];
  return (
    <div class="slideover-backdrop" onClick={onClose}>
      <div ref={ref} tabIndex={-1} class="slideover" role="dialog" aria-modal="true" aria-label="Plan de jeu" onClick={(e) => e.stopPropagation()}>
        <header class="slideover__head">
          <h2>Plan de jeu</h2>
          <button type="button" class="btn btn--quiet btn--icon" aria-label="Fermer" onClick={onClose}>
            ✕
          </button>
        </header>
        <div class="slideover__body">
          <p class="plan__title">{plan.title}</p>
          <details class="plan__strength">
            <summary>Force de la main : {plan.strength.points} points</summary>
            <ul>
              {plan.strength.lines.map((l, i) => (
                <li key={i}>
                  {l.label} : {l.pts}
                </li>
              ))}
            </ul>
          </details>
          <ul class="plan__bullets">
            {plan.plan.map((b, i) => (
              <li key={i}>{b}</li>
            ))}
          </ul>
          {rules.length > 0 && (
            <p class="plan__rules">
              Voir la règle :{' '}
              {rules.map((id) => (
                <button key={id} type="button" class="btn btn--link btn--inline" onClick={() => onOpenRule(id)}>
                  {rule(id).title}
                </button>
              ))}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
