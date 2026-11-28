import { createPortal } from 'preact/compat';
import { useState } from 'preact/hooks';
import type { BidGuide as Guide, GuideRow } from '../coach/coach';
import { VERDICT_LABEL } from '../coach/phrases';
import type { Bid } from '../engine/game';
import type { RuleId } from '../rules/rulebook';
import { useDialog } from './useDialog';

export interface BidGuideProps {
  guide: Guide;
  onOpenRule: (id: RuleId) => void;
}

const VERDICT_CLASS = { recommandé: 'ok', limite: 'mid', déconseillé: 'bad', impossible: 'off' } as const;
const signedPts = (n: number) => (n > 0 ? `+${n}` : `−${-n}`);

/** Bidding guide (design goal 9): a compact row per bid; tap a row for its details in a popover. */
export function BidGuide({ guide, onOpenRule }: BidGuideProps) {
  const [open, setOpen] = useState<Bid | null>(null);
  const openRow = guide.rows.find((r) => r.bid === open);
  return (
    <section class="guide" aria-label="Guide des enchères">
      <header class="guide__head">
        <h2 class="guide__title">Guide des enchères</h2>
        <span class="guide__links">
          <button type="button" class="btn btn--link btn--inline" onClick={() => onOpenRule('regle.contrats')}>
            Contrats
          </button>
          <button type="button" class="btn btn--link btn--inline" onClick={() => onOpenRule('regle.score')}>
            Score
          </button>
        </span>
      </header>
      <ul class="guide__rows">
        {guide.rows.map((r) => (
          <li key={r.bid} class="guide__row">
            <button type="button" class="guide__summary" aria-haspopup="dialog" onClick={() => setOpen(r.bid)}>
              <span class="guide__bid">{r.label}</span>
              {r.mult > 0 && <span class="guide__mult">×{r.mult}</span>}
              {guide.recommended === r.bid && <span class="guide__star">conseillé</span>}
              <span class={`verdict verdict--${VERDICT_CLASS[r.verdict]}`}>{VERDICT_LABEL[r.verdict]}</span>
            </button>
          </li>
        ))}
      </ul>
      {openRow && <Details row={openRow} onOpenRule={onOpenRule} onClose={() => setOpen(null)} />}
    </section>
  );
}

function Details({ row, onOpenRule, onClose }: { row: GuideRow; onOpenRule: (id: RuleId) => void; onClose: () => void }) {
  const ref = useDialog<HTMLDivElement>(onClose);
  const title = `${row.label}${row.mult > 0 ? ` ×${row.mult}` : ''} : ${VERDICT_LABEL[row.verdict].toLowerCase()}`;
  const openRule = (id: RuleId) => {
    onClose();
    onOpenRule(id);
  };
  const max = Math.max(row.threshold * 1.4, row.score, row.counted, 1);
  const pct = (n: number) => `${Math.max(0, Math.min(100, (n / max) * 100))}%`;
  // Portalled: the table centre is a size container, which would trap a fixed popover inside it.
  return createPortal(
    <div class="popover-backdrop" onClick={onClose}>
      <div ref={ref} tabIndex={-1} class="popover popover--guide" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <p class="popover__msg">{title}</p>
        <div class="guide__details">
          {row.chien && <p>{row.chien}</p>}
          {row.vsPrevious && <p>{row.vsPrevious}</p>}
          {row.stake && <p class="guide__stake">{row.stake}</p>}
          {row.verdict !== 'impossible' && (
            <div class="guide__score">
              <div class="meter" role="img" aria-label={`Compte ${row.counted} points pour un seuil de ${row.threshold}`}>
                <div class={`meter__fill${row.counted >= row.threshold ? ' meter__fill--ok' : ''}`} style={{ width: pct(row.counted) }} />
                <div class="meter__mark" style={{ left: pct(row.threshold) }} />
              </div>
              <p>
                Main : {row.score} points
                {row.adjustments.length > 0 && <> · après ajustements : {row.counted}</>} · seuil : {row.threshold}
              </p>
              {row.adjustments.length > 0 && (
                <ul class="guide__adjust">
                  {row.adjustments.map((a) => (
                    <li key={a.id}>
                      <strong>{signedPts(a.points)}</strong> {a.text}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {row.policyNote && <p class="guide__policy">{row.policyNote}</p>}
          <ul class="guide__reasons">
            {row.reasons.map((r, i) => (
              <li key={`${r.id}-${i}`}>
                {r.text}
                {r.rule && (
                  <>
                    {' '}
                    <button type="button" class="btn btn--link btn--inline" onClick={() => openRule(r.rule!)}>
                      Voir la règle
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
        <div class="popover__actions">
          <button type="button" class="btn btn--quiet" onClick={onClose}>
            Fermer
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
