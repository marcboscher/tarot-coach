import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { Advice, HandPlan } from '../coach/coach';
import type { Action } from '../engine/game';
import { type RuleId, rule } from '../rules/rulebook';
import { withArticle } from '../strategy/fr';
import type { Reason } from '../strategy/types';
import { bidLabel } from './BidPanel';
import { CardView, type ShowIndex } from './CardView';
import { AskAi } from './AskAi';
import { AiIcon, CoachIcon, PlanIcon } from './CoachIcon';
import { useDialog } from './useDialog';

/** Slide-over on ivory paper (coach screens). */
function SlideOver({ title, icon = <CoachIcon />, onClose, children }: { title: string; icon?: ComponentChildren; onClose: () => void; children: ComponentChildren }) {
  const ref = useDialog<HTMLDivElement>(onClose);
  return (
    <div class="slideover-backdrop" onClick={onClose}>
      <div ref={ref} tabIndex={-1} class="slideover" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <header class="slideover__head">
          <h2>
            {icon}
            {title}
          </h2>
          <button type="button" class="btn btn--quiet btn--icon" aria-label="Fermer" onClick={onClose}>
            ✕
          </button>
        </header>
        <div class="slideover__body">{children}</div>
      </div>
    </div>
  );
}

function RuleLinks({ reasons, onOpenRule }: { reasons: Reason[]; onOpenRule: (id: RuleId) => void }) {
  const rules = [...new Set(reasons.flatMap((r) => (r.rule ? [r.rule] : [])))];
  if (rules.length === 0) return null;
  return (
    <p class="plan__rules">
      Voir la règle :{' '}
      {rules.map((id) => (
        <button key={id} type="button" class="btn btn--link btn--inline" onClick={() => onOpenRule(id)}>
          {rule(id).title}
        </button>
      ))}
    </p>
  );
}

export interface CoachPanelProps {
  plan: HandPlan;
  onClose: () => void;
  onOpenRule: (id: RuleId) => void;
}

/** The coach's game plan for this hand. */
export function CoachPanel({ plan, onClose, onOpenRule }: CoachPanelProps) {
  return (
    <SlideOver title="Plan de jeu" icon={<PlanIcon />} onClose={onClose}>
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
      <RuleLinks reasons={plan.reasons} onOpenRule={onOpenRule} />
    </SlideOver>
  );
}

/** The action in words, with its card(s) when it has some. */
function ActionView({ action, showIndex }: { action: Action; showIndex: ShowIndex }) {
  const cards = (cs: string[]) => (
    <span class="advice__cards">
      {cs.map((c) => (
        <CardView key={c} card={c} size="small" showIndex={showIndex} />
      ))}
    </span>
  );
  switch (action.type) {
    case 'bid':
      return <div class="advice__action">{bidLabel(action.bid)}</div>;
    case 'ecart':
      return (
        <div class="advice__action">
          Écartez {cards(action.cards)}
        </div>
      );
    case 'chelem':
      return <div class="advice__action">{action.announce ? 'Annoncez le chelem' : "N'annoncez pas de chelem"}</div>;
    case 'poignee':
      return action.cards ? (
        <div class="advice__action">
          Annoncez une poignée de {action.cards.length} atouts {cards(action.cards)}
        </div>
      ) : (
        <div class="advice__action">N'annoncez pas de poignée</div>
      );
    case 'play':
      return (
        <div class="advice__action">
          Jouez {withArticle(action.card)} {cards([action.card])}
        </div>
      );
  }
}

export interface AdvicePanelProps {
  advice: Advice;
  showIndex: ShowIndex;
  onClose: () => void;
  onOpenRule: (id: RuleId) => void;
  /** The prompt for "Consulter votre IA" (the player's view of the deal and this advice). */
  aiPrompt?: string;
}

/** Copies `text`: the Clipboard API, else a selected textarea and the legacy copy command. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall back below */
  }
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  try {
    return typeof document.execCommand === 'function' && document.execCommand('copy');
  } catch {
    return false;
  } finally {
    area.remove();
  }
}

/** "Conseil": what to do now, why, what the coach is tracking, and a close alternative. */
export function AdvicePanel({ advice, showIndex, onClose, onOpenRule, aiPrompt }: AdvicePanelProps) {
  const [askAi, setAskAi] = useState(false);
  if (askAi && aiPrompt) {
    return (
      <SlideOver title="Consulter votre IA" icon={<AiIcon />} onClose={onClose}>
        <AskAi prompt={aiPrompt} copy={copyText} onBack={() => setAskAi(false)} />
      </SlideOver>
    );
  }
  return (
    <SlideOver title="Conseil" onClose={onClose}>
      <ActionView action={advice.recommended} showIndex={showIndex} />
      {advice.why.length > 0 && (
        <>
          <h3 class="advice__section">Pourquoi</h3>
          <ul class="advice__list">
            {advice.why.map((r, i) => (
              <li key={i}>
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
        </>
      )}
      {advice.tracking.length > 0 && (
        <>
          <h3 class="advice__section">Ce que le coach suit</h3>
          <ul class="advice__list">
            {advice.tracking.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
        </>
      )}
      {advice.alternative && (
        <>
          <h3 class="advice__section">Autre possibilité</h3>
          <ActionView action={advice.alternative.action} showIndex={showIndex} />
          <p>{advice.alternative.whyWorse}</p>
        </>
      )}
      {aiPrompt && (
        <p class="report">
          <button type="button" class="btn btn--link btn--inline" onClick={() => setAskAi(true)}>
            <AiIcon />
            Consulter votre IA
          </button>
        </p>
      )}
    </SlideOver>
  );
}
