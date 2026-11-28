import type { Match } from '../app/match';
import { contractLabel } from '../engine/scoring';
import { Modal } from './Modal';
import { SEAT_NAMES, signed } from './format';

export function ScoreSheet({ match, onClose }: { match: Match; onClose: () => void }) {
  return (
    <Modal title="Feuille de score" onClose={onClose} wide>
      {match.deals.length === 0 ? (
        <p>Aucune donne terminée pour l'instant.</p>
      ) : (
        <div class="scores__wrap">
          <table class="scores">
            <thead>
              <tr>
                <th>Donne</th>
                <th>Contrat</th>
                {SEAT_NAMES.map((n) => (
                  <th key={n} class="num">
                    {n}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {match.deals.map((d, i) => (
                <tr key={i}>
                  <td>{i + 1}</td>
                  <td>
                    {contractLabel(d.contract)} ({SEAT_NAMES[d.taker]})
                  </td>
                  {d.deltas.map((v, s) => (
                    <td key={s} class={`num${s === d.taker ? ' is-taker' : ''}`}>
                      {signed(v)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th colSpan={2}>Total</th>
                {match.totals.map((t, s) => (
                  <th key={s} class="num">
                    {signed(t)}
                  </th>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </Modal>
  );
}
