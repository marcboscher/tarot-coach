import { useEffect, useRef, useState } from 'preact/hooks';
import { humanAct, isDealOver, needsComputer, nextDeal, stepComputer, undo } from '../app/controller';
import { type Match, newMatch } from '../app/match';
import { clear, load, save } from '../app/store';
import { type Action, type GameState, IllegalAction } from '../engine/game';

/** How long a completed trick stays on the table before it is collected (tap to collect sooner). */
export const TRICK_HOLD_MS = 900;
const SWEEP_MS = 350;
/** The revealed chien stays in view at least this long when a computer player takes. */
const CHIEN_VIEW_MS = 2500;
const REDEAL_BANNER_MS = 1800;
const MAX_REDEALS = 20;

export interface TrickHold {
  index: number;
  sweeping: boolean;
}

const completedTricks = (s: GameState): number => s.tricks.filter((t) => t.winner !== null).length;

export const REDEAL_TEXT: Record<NonNullable<GameState['redealReason']>, string> = {
  'all-pass': 'Tout le monde a passé : nouvelle donne.',
  'petit-sec': 'Petit sec : la donne est annulée.',
};

/**
 * The match and its app loop: computer seats play at `speedMs`, each completed trick stays visible
 * for TRICK_HOLD_MS, cancelled deals are announced then redealt. Every change is saved.
 * `paused` (a screen or dialog covers the table) stops the computer seats and the timers.
 */
export function useMatch(speedMs: number, paused = false) {
  const [match, setMatch] = useState<Match>(() => {
    const m = load() ?? newMatch();
    save(m);
    return m;
  });
  const [hold, setHold] = useState<TrickHold | null>(null);
  const [error, setError] = useState<string | null>(null);
  const seen = useRef(completedTricks(match.current));
  const redeals = useRef(0);

  const commit = (next: Match) => {
    const done = completedTricks(next.current);
    if (done > seen.current) setHold({ index: done - 1, sweeping: false });
    else if (done < seen.current) setHold(null);
    seen.current = done;
    save(next);
    setMatch(next);
  };

  // Computer seats.
  const holding = hold !== null;
  useEffect(() => {
    if (paused || holding || !needsComputer(match)) return;
    const s = match.current;
    const delay = s.phase === 'ecart' && (s.contract === 'prise' || s.contract === 'garde') ? Math.max(CHIEN_VIEW_MS, speedMs) : speedMs;
    const t = setTimeout(() => commit(stepComputer(match)), delay);
    return () => clearTimeout(t);
  }, [match, holding, speedMs, paused]);

  // Completed trick: visible, then swept to the winner.
  useEffect(() => {
    if (!hold || paused) return;
    const t = setTimeout(() => setHold(hold.sweeping ? null : { ...hold, sweeping: true }), hold.sweeping ? SWEEP_MS : TRICK_HOLD_MS);
    return () => clearTimeout(t);
  }, [hold, paused]);

  // Cancelled deal: banner, then a new deal (guarded against an endless run of redeals).
  const redealing = isDealOver(match) === 'redeal';
  useEffect(() => {
    if (!redealing) {
      redeals.current = 0;
      return;
    }
    if (paused) return;
    const t = setTimeout(() => {
      if (redeals.current++ < MAX_REDEALS) commit(nextDeal(match));
    }, REDEAL_BANNER_MS);
    return () => clearTimeout(t);
  }, [match, redealing, paused]);

  return {
    match,
    hold,
    error,
    dismissError: () => setError(null),
    collectTrick: () => {
      if (hold && !hold.sweeping) setHold({ ...hold, sweeping: true });
    },
    act: (a: Action) => {
      try {
        setHold(null);
        commit(humanAct(match, a));
        setError(null);
      } catch (e) {
        if (e instanceof IllegalAction) setError(e.message);
        else throw e;
      }
    },
    undo: () => {
      setHold(null);
      commit(undo(match));
    },
    canUndo: match.snapshots.length > 0,
    nextDeal: () => commit(nextDeal(match)),
    skipRedeal: () => {
      if (redealing) commit(nextDeal(match));
    },
    newGame: () => {
      clear();
      setHold(null);
      commit(newMatch());
    },
  };
}
