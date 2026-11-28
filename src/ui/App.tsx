import { useEffect, useState } from 'preact/hooks';
import { isDealOver } from '../app/controller';
import { type Settings as SettingsData, loadSettings, saveSettings } from '../app/settings';
import { handPlan } from '../coach/coach';
import { contractLabel } from '../engine/scoring';
import { infoSet } from '../knowledge/infoset';
import type { RuleId } from '../rules/rulebook';
import { About } from './About';
import { CoachPanel } from './CoachPanel';
import { DealSummary } from './DealSummary';
import { Modal } from './Modal';
import { Rulebook } from './Rulebook';
import { ScoreSheet } from './ScoreSheet';
import { Settings } from './Settings';
import { CardsPopover, type ShownCards, Table } from './Table';
import { useDialog } from './useDialog';
import { SEAT_NAMES, signed } from './format';
import { REDEAL_STUCK_TEXT, REDEAL_TEXT, useMatch } from './useMatch';

type Overlay = 'settings' | 'about' | 'scores' | 'confirm-new' | null;

export function App() {
  const [settings, setSettings] = useState<SettingsData>(loadSettings);
  const [rules, setRules] = useState<{ focus: RuleId | null } | null>(null);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [menu, setMenu] = useState(false);
  const [shown, setShown] = useState<ShownCards | null>(null);
  const [planOpen, setPlanOpen] = useState(false);

  const game = useMatch(settings.aiSpeedMs, rules !== null || overlay !== null || menu || shown !== null || planOpen);
  const { match, hold } = game;
  const s = match.current;
  const dealKey = `${match.deals.length}-${s.seed}`;
  const planAvailable = s.phase !== 'done' && s.phase !== 'redeal';

  // A new deal: the plan opens by itself in 'auto' coaching, else it waits behind its chip.
  useEffect(() => {
    setPlanOpen(settings.coachLevel === 'auto' && s.phase === 'bidding');
  }, [dealKey]);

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

  return (
    <div class="app">
      <header class="topbar">
        <div class="topbar__brand">Tarot Coach</div>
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
          <button type="button" class="btn btn--bar" disabled title="Bientôt disponible">
            Conseil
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
                  ['À propos', fromMenu(() => setOverlay('about'))],
                ]}
              />
            )}
          </div>
        </nav>
      </header>

      <main class="room">
        {planAvailable && (
          <button type="button" class="chip coach-chip" onClick={() => setPlanOpen(true)}>
            Plan de jeu
          </button>
        )}
        <Table
          match={match}
          hold={hold}
          banner={banner}
          showIndex={settings.showIndex}
          bidGuide={settings.bidGuide}
          onAct={game.act}
          onOpenRule={openRule}
          onCollect={game.collectTrick}
          onBannerTap={game.skipRedeal}
          chienPending={game.chienPending}
          onAckChien={game.ackChien}
          onShowCards={setShown}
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
      {shown && <CardsPopover shown={shown} showIndex={settings.showIndex} onClose={() => setShown(null)} />}

      {showSummary && (
        <DealSummary
          state={s}
          onNext={game.nextDeal}
          onScoreSheet={() => setOverlay('scores')}
          onOpenRule={openRule}
          showIndex={settings.showIndex}
        />
      )}
      {planOpen && planAvailable && <CoachPanel plan={handPlan(infoSet(s, 0))} onClose={() => setPlanOpen(false)} onOpenRule={openRule} />}
      {overlay === 'scores' && <ScoreSheet match={match} onClose={() => setOverlay(null)} />}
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
    </div>
  );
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
