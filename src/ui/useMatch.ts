import { useEffect, useRef, useState } from 'preact/hooks';
import { humanAct, isDealOver, needsComputer, nextDeal, stepComputer, undo } from '../app/controller';
import { type Match, newMatch } from '../app/match';
import { clear, load, save } from '../app/store';
import type { AfterTrick } from '../app/settings';
import { type Action, type GameState, IllegalAction, apply } from '../engine/game';
import { HUMAN_SEAT } from '../app/match';

/** How long a completed trick stays on the table when it moves on by itself (setting « Après chaque pli »). */
export const AFTER_TRICK_MS: Record<Exclude<AfterTrick, 'clic'>, number> = { lent: 2500, rapide: 900 };
/** The collected trick slides to its winner (matches the `.trick` transition). */
export const SWEEP_MS = 300;
const REDEAL_BANNER_MS = 1800;
const MAX_REDEALS = 20;
const ERROR_MS = 4000;
const SAVE_FAILED_MS = 4000;

/** Discreet, non-blocking notice when the match could not be saved (storage unavailable or full). */
export const SAVE_FAILED_TEXT = 'Sauvegarde impossible';

export interface TrickHold {
  index: number;
  sweeping: boolean;
}

const completedTricks = (s: GameState): number => s.tricks.filter((t) => t.winner !== null).length;

/** Shown instead of redealing on its own after MAX_REDEALS cancelled deals in a row. */
export const REDEAL_STUCK_TEXT = 'Beaucoup de donnes annulées de suite : touchez pour redistribuer.';

/**
 * The player took and the chelem question is off: answer « non » as part of the move that led here
 * (no separate undo step, nothing for the review), so play starts at once.
 */
export function skipChelemQuestion(m: Match): Match {
  const s = m.current;
  if (s.phase !== 'announce' || s.taker !== HUMAN_SEAT) return m;
  return { ...m, current: apply(s, { type: 'chelem', seat: HUMAN_SEAT, announce: false }) };
}

/** A computer took Prise/Garde: the chien is shown to everyone and waits for "Continuer". */
export function chienKey(m: Match): string | null {
  const s = m.current;
  const shown = s.phase === 'ecart' && (s.contract === 'prise' || s.contract === 'garde') && s.taker !== null && s.taker !== 0;
  return shown ? `${m.deals.length}-${m.redeals}` : null;
}

export const REDEAL_TEXT: Record<NonNullable<GameState['redealReason']>, string> = {
  'all-pass': 'Tout le monde a passé : nouvelle donne.',
  'petit-sec': 'Petit sec : la donne est annulée.',
};

/**
 * The match and its app loop: computer seats play at `speedMs`, each completed trick stays visible
 * until the player collects it, cancelled deals are announced then redealt. Every change is saved.
 * `paused` (a screen or dialog covers the table) stops the computer seats and the timers.
 * `askChelem` off: when the player takes, « Annoncer un chelem ? » is answered « non » without asking.
 */
export function useMatch(speedMs: number, paused = false, afterTrick: AfterTrick = 'clic', askChelem = true) {
  const [match, setMatch] = useState<Match>(() => load() ?? newMatch());
  const [saveFailed, setSaveFailed] = useState(false);
  /** Last save's outcome: the notice shows once per run of failures, not after every move. */
  const saveOk = useRef(true);
  const persist = (m: Match) => {
    const ok = save(m);
    if (!ok && saveOk.current) setSaveFailed(true);
    saveOk.current = ok;
  };
  useEffect(() => persist(match), []);
  const [hold, setHold] = useState<TrickHold | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chienSeen, setChienSeen] = useState<string | null>(null);
  const [redealStuck, setRedealStuck] = useState(false);
  const seen = useRef(completedTricks(match.current));
  const redeals = useRef(0);
  const chien = chienKey(match);
  const chienPending = chien !== null && chien !== chienSeen;

  const commit = (reached: Match) => {
    const next = askChelem ? reached : skipChelemQuestion(reached);
    const done = completedTricks(next.current);
    if (done > seen.current) setHold({ index: done - 1, sweeping: false });
    else if (done < seen.current) setHold(null);
    seen.current = done;
    persist(next);
    setMatch(next);
  };

  // Computer seats.
  const holding = hold !== null;
  useEffect(() => {
    if (paused || holding || chienPending || !needsComputer(match)) return;
    const t = setTimeout(() => commit(stepComputer(match)), speedMs);
    return () => clearTimeout(t);
  }, [match, holding, speedMs, paused, chienPending]);

  useEffect(() => {
    if (!saveFailed) return;
    const t = setTimeout(() => setSaveFailed(false), SAVE_FAILED_MS);
    return () => clearTimeout(t);
  }, [saveFailed]);

  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(null), ERROR_MS);
    return () => clearTimeout(t);
  }, [error]);

  // Completed trick: stays on the table until the player collects it ("Continuer", a tap, Space or Enter),
  // or by itself after a delay when the setting says so; then it slides to its winner.
  useEffect(() => {
    if (!hold || hold.sweeping || paused || afterTrick === 'clic') return;
    const t = setTimeout(() => setHold({ ...hold, sweeping: true }), AFTER_TRICK_MS[afterTrick]);
    return () => clearTimeout(t);
  }, [hold, paused, afterTrick]);
  useEffect(() => {
    if (!hold || !hold.sweeping || paused) return;
    const t = setTimeout(() => setHold(null), SWEEP_MS);
    return () => clearTimeout(t);
  }, [hold, paused]);

  // Cancelled deal: banner, then a new deal (guarded against an endless run of redeals).
  const redealing = isDealOver(match) === 'redeal';
  useEffect(() => {
    if (!redealing) {
      redeals.current = 0;
      setRedealStuck(false);
      return;
    }
    if (paused) return;
    if (redeals.current >= MAX_REDEALS) {
      setRedealStuck(true); // the banner now asks for a tap (skipRedeal)
      return;
    }
    const t = setTimeout(() => {
      redeals.current++;
      commit(nextDeal(match));
    }, REDEAL_BANNER_MS);
    return () => clearTimeout(t);
  }, [match, redealing, paused]);

  return {
    match,
    hold,
    error,
    chienPending,
    ackChien: () => setChienSeen(chien),
    redealStuck,
    saveFailed,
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
      setChienSeen(null); // the chien may be revealed again in the replayed deal
      commit(undo(match));
    },
    canUndo: match.snapshots.length > 0,
    nextDeal: () => commit(nextDeal(match)),
    skipRedeal: () => {
      if (!redealing) return;
      redeals.current = 0;
      setRedealStuck(false);
      commit(nextDeal(match));
    },
    newGame: () => {
      clear();
      setHold(null);
      setChienSeen(null);
      commit(newMatch());
    },
  };
}
