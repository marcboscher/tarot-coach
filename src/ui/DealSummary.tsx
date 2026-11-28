import type { Review as ReviewData } from '../coach/review';
import type { GameState } from '../engine/game';
import { contractLabel } from '../engine/scoring';
import type { RuleId } from '../rules/rulebook';
import { CardView, type ShowIndex } from './CardView';
import { Modal } from './Modal';
import { OF_SEAT, SEAT_NAMES, num, signed } from './format';
import { Review } from './Review';

export interface DealSummaryProps {
  state: GameState;
  onNext: () => void;
  onScoreSheet: () => void;
  onOpenRule: (id: RuleId) => void;
  showIndex: ShowIndex;
  /** The human's decisions against the coach in this deal. */
  review?: ReviewData;
}

export function DealSummary({ state, onNext, onScoreSheet, onOpenRule, showIndex, review }: DealSummaryProps) {
  const sc = state.score;
  if (!sc || state.contract === null || state.taker === null) return null;
  const taker = state.taker;
  const label = contractLabel(state.contract);
  const title = `${taker === 0 ? `Votre ${label}` : `${label} ${OF_SEAT[taker]}`} : ${sc.won ? 'réussie' : 'chutée'}`;
  const aside =
    state.contract === 'garde_sans' ? 'Chien (compté pour le preneur)' : state.contract === 'garde_contre' ? 'Chien (compté pour la défense)' : 'Écart du preneur';
  const asideCards = state.contract === 'garde_sans' || state.contract === 'garde_contre' ? state.chien : state.ecart;

  return (
    <Modal
      title={title}
      wide
      actions={
        <>
          <button type="button" class="btn" onClick={onScoreSheet}>
            Feuille de score
          </button>
          <button type="button" class="btn btn--primary" onClick={onNext}>
            Donne suivante
          </button>
        </>
      }
    >
      <p class="summary__lead">
        {num(sc.takerPoints)} points avec {sc.oudlers} bout{sc.oudlers > 1 ? 's' : ''} ; il en fallait {sc.needed}.{' '}
        {sc.won ? `Contrat réussi de ${num(sc.diff)}.` : `Contrat chuté de ${num(sc.diff)}.`}
      </p>
      <table class="summary__lines">
        <caption>Détail, par défenseur (point de vue du preneur)</caption>
        <tbody>
          {sc.lines.map((l, i) => (
            <tr key={i}>
              <td>{l.label}</td>
              <td class="num">{signed(l.value)}</td>
              <td>
                <button type="button" class="btn btn--link btn--inline" onClick={() => onOpenRule(l.rule)}>
                  Voir la règle
                </button>
              </td>
            </tr>
          ))}
          <tr class="summary__total">
            <td>Total par défenseur</td>
            <td class="num">{signed(sc.perDefender)}</td>
            <td>
              <button type="button" class="btn btn--link btn--inline" onClick={() => onOpenRule('regle.score')}>
                Voir la règle
              </button>
            </td>
          </tr>
        </tbody>
      </table>
      <ul class="summary__players">
        {sc.deltas.map((d, seat) => (
          <li key={seat} class={seat === taker ? 'is-taker' : ''}>
            <span>
              {SEAT_NAMES[seat]}
              {seat === taker ? ' ♛' : ''}
            </span>
            <strong>{signed(d)}</strong>
          </li>
        ))}
      </ul>
      {asideCards.length > 0 && (
        <div class="summary__aside">
          <p>{aside}</p>
          <div class="summary__cards">
            {asideCards.map((c) => (
              <CardView key={c} card={c} size="small" showIndex={showIndex} />
            ))}
          </div>
        </div>
      )}
      {review && <Review review={review} onOpenRule={onOpenRule} />}
    </Modal>
  );
}
