import { useEffect, useRef, useState } from 'preact/hooks';
import { isDealOver, isHumanTurn } from '../app/controller';
import { type Settings as SettingsData, loadSettings, namesAsked, saveSettings, tourDone } from '../app/settings';
import { setSeatNames } from '../engine/seats';
import { type Advice, advise, explainMove, handPlan } from '../coach/coach';
import { tracking } from '../coach/advise';
import { aiPrompt } from '../coach/aiPrompt';
import { deviates, reviewDeal } from '../coach/review';
import { withArticle } from '../strategy/fr';
import type { CardId } from '../engine/cards';
import type { GameState } from '../engine/game';
import { contractLabel } from '../engine/scoring';
import { infoSet } from '../knowledge/infoset';
import type { RuleId } from '../rules/rulebook';
import { About } from './About';
import { AdvicePanel, CoachPanel } from './CoachPanel';
import { DealSummary } from './DealSummary';
import { Modal } from './Modal';
import { NamesDialog } from './Names';
import { Rulebook } from './Rulebook';
import { ScoreSheet } from './ScoreSheet';
import { Settings } from './Settings';
import { Tour } from './Tour';
import { useShortcuts } from './shortcuts';
import { CardsPopover, LastTrickPopover, type ShownCards, Table, canShowLastTrick } from './Table';
import { ExplainPopover } from './TrickArea';
import { useDialog } from './useDialog';
import { SEAT_NAMES, signed } from './format';
import { REDEAL_STUCK_TEXT, REDEAL_TEXT, SAVE_FAILED_TEXT, useMatch } from './useMatch';

type Overlay = 'names' | 'settings' | 'about' | 'scores' | 'confirm-new' | null;

export function App() {
  const [settings, setSettings] = useState<SettingsData>(loadSettings);
  setSeatNames(settings.names); // before anything below renders a name
  const [rules, setRules] = useState<{ focus: RuleId | null } | null>(null);
  // First launch: offer to name the players (once, whatever the answer).
  const [overlay, setOverlay] = useState<Overlay>(() => (namesAsked() ? null : 'names'));
  /** The guided tour: pending at the first launch (after the names), or replayed from the menu. */
  const [tour, setTour] = useState(() => !tourDone());
  const [menu, setMenu] = useState(false);
  const [shown, setShown] = useState<ShownCards | null>(null);
  const [planOpen, setPlanOpen] = useState(false);
  /** The last "Conseil" and the state it was given for (its cards glow while that decision is pending). */
  const [advice, setAdvice] = useState<{ state: GameState; advice: Advice } | null>(null);
  const [adviceOpen, setAdviceOpen] = useState(false);
  const [explain, setExplain] = useState<{ trickIndex: number; seat: number } | null>(null);
  const [lastOpen, setLastOpen] = useState(false);
  /** Live flag: the advice recorded for the human's last card when it went against the coach. */
  const [flag, setFlag] = useState<RecordedAdvice | null>(null);
  /** That recorded advice, opened from the toast ("Pourquoi ?"). */
  const [flagged, setFlagged] = useState<RecordedAdvice | null>(null);

  const busy = rules !== null || overlay !== null || menu || shown !== null || planOpen || adviceOpen || flagged !== null || explain !== null || lastOpen;
  // The tour holds play while pending, and shows once nothing else is open (the names dialog first).
  const paused = busy || tour;
  const game = useMatch(settings.aiSpeedMs, paused, settings.afterTrick, settings.askChelem);
  const { match, hold } = game;
  const s = match.current;
  const dealKey = `${match.deals.length}-${s.seed}`;
  const planAvailable = s.phase !== 'done' && s.phase !== 'redeal';

  // A new deal: the plan opens by itself in 'auto' coaching, else it waits behind its chip.
  useEffect(() => {
    setPlanOpen(settings.coachLevel === 'auto' && s.phase === 'bidding');
    setFlag(null); // a flag belongs to the deal it was raised in
  }, [dealKey]);

  // A new human card against the coach (beyond the review threshold): a short, non-blocking toast.
  const decisionCount = useRef(match.decisions.length);
  useEffect(() => {
    const grew = match.decisions.length > decisionCount.current;
    decisionCount.current = match.decisions.length;
    const last = match.decisions[match.decisions.length - 1];
    const before = match.snapshots[match.snapshots.length - 1];
    if (!grew || !settings.liveFlags || !last || !before || last.humanAction.type !== 'play' || last.coachAction.type !== 'play' || !deviates(last)) return;
    setFlag({
      state: before,
      advice: { recommended: last.coachAction, why: last.coachReasons, tracking: tracking(infoSet(before, 0)) },
    });
  }, [match.decisions.length]);
  useEffect(() => {
    if (!flag) return;
    const t = setTimeout(() => setFlag(null), FLAG_MS);
    return () => clearTimeout(t);
  }, [flag]);

  const openRule = (focus: RuleId | null) => setRules({ focus });
  const changeSettings = (next: SettingsData) => {
    setSettings(next);
    saveSettings(next);
  };
  const fromMenu = (f: () => void) => () => {
    setMenu(false);
    f();
  };

  const over = isDealOver(match);
  const banner = over === 'redeal' && s.redealReason ? (game.redealStuck ? REDEAL_STUCK_TEXT : REDEAL_TEXT[s.redealReason]) : null;
  const showSummary = over === 'done' && !hold;

  const canAdvise = isHumanTurn(match) && !hold && !game.chienPending && DECISION_PHASES.has(s.phase);
  const openAdvice = () => {
    setAdvice({ state: s, advice: advise(infoSet(s, 0)) });
    setAdviceOpen(true);
  };
  const openPlan = planAvailable ? () => setPlanOpen(true) : undefined;
  // Keyboard: C, P, D and Space/Enter do what the icon buttons do, when those are available and no dialog is open.
  const tableFree = !paused && !showSummary;
  useShortcuts({
    conseil: tableFree && canAdvise && openAdvice,
    plan: tableFree && openPlan,
    dernier: tableFree && canShowLastTrick(s) && (() => setLastOpen(true)),
    continuer: tableFree && (hold && !hold.sweeping ? game.collectTrick : game.chienPending && !banner ? game.ackChien : null),
  });
  const current = advice && advice.state === s ? advice.advice : null;
  const advised = current ? advisedCards(current) : undefined;
  const explained = explain && s.tricks[explain.trickIndex]?.cards.some((p) => p.seat === explain.seat) ? explainMove(s, explain.trickIndex, explain.seat) : null;

  return (
    <div class="app">
      <header class="topbar">
        <div class="topbar__brand">
          <img class="topbar__logo" src={`${import.meta.env.BASE_URL}icons/brand-96.png`} alt="" width={30} height={30} />
          <span class="topbar__name">Tarot Coach</span>
        </div>
        <div class="topbar__info">
          <span>Donne {match.deals.length + 1}</span>
          {s.contract && s.taker !== null && (
            <span class="topbar__contract">
              {contractLabel(s.contract)} · {SEAT_NAMES[s.taker]}
            </span>
          )}
        </div>
        <nav class="topbar__actions">
          <button type="button" class="btn btn--bar" onClick={() => setOverlay('scores')} aria-label="Feuille de score">
            Score <strong>{signed(match.totals[0])}</strong>
          </button>
          <button type="button" class="btn btn--bar" onClick={() => openRule(null)}>
            Règles
          </button>
          <div class="menu">
            <button type="button" class="btn btn--bar" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>
              Menu
            </button>
            {menu && (
              <Menu
                onClose={() => setMenu(false)}
                items={[
                  ['Annuler mon dernier coup', fromMenu(game.undo), !game.canUndo],
                  ['Feuille de score', fromMenu(() => setOverlay('scores'))],
                  ['Paramètres', fromMenu(() => setOverlay('settings'))],
                  ['Nouvelle partie', fromMenu(() => setOverlay('confirm-new'))],
                  ['Visite guidée', fromMenu(() => setTour(true))],
                  ['À propos', fromMenu(() => setOverlay('about'))],
                ]}
              />
            )}
          </div>
        </nav>
      </header>

      <main class="room">
        <Table
          match={match}
          hold={hold}
          banner={banner}
          showIndex={settings.showIndex}
          onAct={game.act}
          onOpenRule={openRule}
          onCollect={game.collectTrick}
          onBannerTap={game.skipRedeal}
          chienPending={game.chienPending}
          onAckChien={game.ackChien}
          onShowCards={setShown}
          advised={advised}
          onExplain={(trickIndex, seat) => setExplain({ trickIndex, seat })}
          canAdvise={canAdvise}
          onAdvise={openAdvice}
          onLastTrick={() => setLastOpen(true)}
          onPlan={openPlan}
        />
      </main>

      {game.error && (
        <div class="toast" role="alert">
          <span>{game.error}</span>
          <button type="button" class="btn btn--quiet" onClick={game.dismissError}>
            OK
          </button>
        </div>
      )}
      {game.saveFailed && (
        <div class="toast toast--quiet" role="status">
          {SAVE_FAILED_TEXT}
        </div>
      )}
      {flag && flag.advice.recommended.type === 'play' && (
        <div class="toast toast--flag" role="status">
          <span>Le coach aurait joué {withArticle(flag.advice.recommended.card)}</span>
          <button
            type="button"
            class="btn btn--link btn--inline"
            onClick={() => {
              setFlagged(flag);
              setFlag(null);
            }}
          >
            Pourquoi ?
          </button>
        </div>
      )}
      {shown && <CardsPopover shown={shown} showIndex={settings.showIndex} onClose={() => setShown(null)} />}

      {showSummary && (
        <DealSummary
          state={s}
          onNext={game.nextDeal}
          onScoreSheet={() => setOverlay('scores')}
          onOpenRule={openRule}
          showIndex={settings.showIndex}
          review={reviewDeal(match, match.deals.length)}
        />
      )}
      {adviceOpen && current && (
        <AdvicePanel
          advice={current}
          showIndex={settings.showIndex}
          onClose={() => setAdviceOpen(false)}
          onOpenRule={openRule}
          aiPrompt={aiPrompt(infoSet(s, 0), current, planAvailable ? handPlan(infoSet(s, 0)) : undefined)}
        />
      )}
      {flagged && (
        <AdvicePanel
          advice={flagged.advice}
          showIndex={settings.showIndex}
          onClose={() => setFlagged(null)}
          onOpenRule={openRule}
          aiPrompt={aiPrompt(infoSet(flagged.state, 0), flagged.advice)}
        />
      )}
      {lastOpen && (
        <LastTrickPopover
          s={s}
          showIndex={settings.showIndex}
          onExplain={(trickIndex, seat) => {
            setLastOpen(false);
            setExplain({ trickIndex, seat });
          }}
          onClose={() => setLastOpen(false)}
        />
      )}
      {explained && <ExplainPopover explanation={explained} onOpenRule={openRule} onClose={() => setExplain(null)} />}
      {planOpen && planAvailable && <CoachPanel plan={handPlan(infoSet(s, 0))} onClose={() => setPlanOpen(false)} onOpenRule={openRule} />}
      {overlay === 'scores' && <ScoreSheet match={match} onClose={() => setOverlay(null)} />}
      {overlay === 'names' && <NamesDialog names={settings.names} onChange={(names) => changeSettings({ ...settings, names })} onClose={() => setOverlay(null)} />}
      {overlay === 'settings' && <Settings settings={settings} onChange={changeSettings} onClose={() => setOverlay(null)} />}
      {overlay === 'about' && <About onClose={() => setOverlay(null)} />}
      {overlay === 'confirm-new' && (
        <Modal
          title="Nouvelle partie"
          onClose={() => setOverlay(null)}
          actions={
            <>
              <button type="button" class="btn" onClick={() => setOverlay(null)}>
                Continuer la partie
              </button>
              <button
                type="button"
                class="btn btn--primary"
                onClick={() => {
                  setOverlay(null);
                  game.newGame();
                }}
              >
                Nouvelle partie
              </button>
            </>
          }
        >
          <p>La partie en cours et ses scores seront abandonnés.</p>
        </Modal>
      )}
      {rules && <Rulebook focus={rules.focus} onClose={() => setRules(null)} />}
      {tour && !busy && !showSummary && <Tour onClose={() => setTour(false)} />}
    </div>
  );
}

/** How long the live flag stays on screen. */
const FLAG_MS = 6000;

type RecordedAdvice = { state: GameState; advice: Advice };

const DECISION_PHASES = new Set<GameState['phase']>(['bidding', 'ecart', 'announce', 'play']);

/** Cards that glow in the hand: the recommended card, écart or poignée. */
function advisedCards(a: Advice): ReadonlySet<CardId> | undefined {
  const r = a.recommended;
  if (r.type === 'play') return new Set([r.card]);
  if (r.type === 'ecart') return new Set(r.cards);
  if (r.type === 'poignee' && r.cards) return new Set(r.cards);
  return undefined;
}

type MenuItem = [label: string, run: () => void, disabled?: boolean];

/** Top-bar menu: focus goes to the first enabled item, Escape closes it. */
function Menu({ items, onClose }: { items: MenuItem[]; onClose: () => void }) {
  const ref = useDialog<HTMLDivElement>(onClose);
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
  }, []);
  return (
    <>
      <div class="menu__backdrop" onClick={onClose} />
      <div ref={ref} tabIndex={-1} class="menu__list" role="menu">
        {items.map(([label, run, disabled]) => (
          <button key={label} type="button" role="menuitem" disabled={disabled} onClick={run}>
            {label}
          </button>
        ))}
      </div>
    </>
  );
}
