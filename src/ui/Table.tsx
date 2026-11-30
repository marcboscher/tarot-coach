import type { Match } from '../app/match';
import type { CardId } from '../engine/cards';
import { type Bid, type GameState, legalActions, pendingActor, poigneePending } from '../engine/game';
import type { Action } from '../engine/game';
import { contractLabel } from '../engine/scoring';
import type { RuleId } from '../rules/rulebook';
import { AnnouncePanel } from './AnnouncePanel';
import { BidPanel, bidLabel } from './BidPanel';
import { CardView, type ShowIndex } from './CardView';
import { EcartPanel } from './EcartPanel';
import { CoachIcon, ContinueIcon, LastTrickIcon, PlanIcon } from './CoachIcon';
import { IconButton } from './IconButton';
import { SHORTCUTS } from './shortcuts';
import { Hand } from './Hand';
import { SEAT_POS, TrickArea } from './TrickArea';
import { Badge, CrownIcon } from './Badge';
import type { TrickHold } from './useMatch';
import { useDialog } from './useDialog';
import { SEAT_NAMES } from './format';

const POIGNEE_LABEL = { simple: 'Poignée simple', double: 'Poignée double', triple: 'Poignée triple' } as const;

export interface TableProps {
  match: Match;
  hold: TrickHold | null;
  banner: string | null;
  showIndex: ShowIndex;
  onAct: (a: Action) => void;
  onOpenRule: (id: RuleId) => void;
  onCollect: () => void;
  onBannerTap: () => void;
  /** A computer took Prise/Garde: the chien waits in the centre for "Continuer". */
  chienPending: boolean;
  onAckChien: () => void;
  onShowCards: (x: ShownCards) => void;
  /** The coach's recommended card(s) for the current decision: they glow in the hand. */
  advised?: ReadonlySet<CardId>;
  /** Tap on a card a computer seat played in the trick shown. */
  onExplain?: (trickIndex: number, seat: number) => void;
  /** "Conseil" next to the hand: enabled only when it is the human's decision. */
  canAdvise?: boolean;
  onAdvise?: () => void;
  /** "Dernier pli": opens the last completed trick. */
  onLastTrick?: () => void;
  /** "Plan de jeu": opens the coach's plan for the deal (absent when there is no plan to show). */
  onPlan?: () => void;
}

/** "Dernier pli" has something to show: a completed trick of the deal being played (or just played). */
export function canShowLastTrick(s: GameState): boolean {
  return lastTrickIndex(s) >= 0 && (s.phase === 'play' || s.phase === 'done');
}

/** Index of the last completed trick of the deal, or -1. */
export function lastTrickIndex(s: GameState): number {
  for (let i = s.tricks.length - 1; i >= 0; i--) if (s.tricks[i].winner !== null) return i;
  return -1;
}

/** The last completed trick, card by card in play order, with who played each card and who won. */
export function LastTrickPopover({
  s,
  showIndex,
  onExplain,
  onClose,
}: {
  s: GameState;
  showIndex: ShowIndex;
  onExplain: (trickIndex: number, seat: number) => void;
  onClose: () => void;
}) {
  const ref = useDialog<HTMLDivElement>(onClose);
  const index = lastTrickIndex(s);
  const trick = index >= 0 ? s.tricks[index] : null;
  return (
    <div class="popover-backdrop" onClick={onClose}>
      <div ref={ref} tabIndex={-1} class="popover popover--cards" role="dialog" aria-modal="true" aria-label="Dernier pli" onClick={(e) => e.stopPropagation()}>
        {trick ? (
          <>
            <p class="popover__msg">
              Pli {index + 1} : {trick.winner === 0 ? 'remporté par vous' : `remporté par ${SEAT_NAMES[trick.winner!]}`}
            </p>
            <div class="popover__cards lasttrick">
              {trick.cards.map((p) => {
                const label = (
                  <span class={`lasttrick__who${p.seat === trick.winner ? ' lasttrick__who--winner' : ''}`}>
                    {p.seat === 0 ? 'Vous' : SEAT_NAMES[p.seat]}
                    {p.seat === trick.winner ? ' ♛' : ''}
                  </span>
                );
                return p.seat === 0 ? (
                  <div key={p.card} class="lasttrick__item">
                    <CardView card={p.card} size="small" showIndex={showIndex} />
                    {label}
                  </div>
                ) : (
                  <button
                    key={p.card}
                    type="button"
                    class="lasttrick__item lasttrick__item--tap"
                    aria-label={`Pourquoi ${SEAT_NAMES[p.seat]} a joué cette carte ?`}
                    onClick={() => onExplain(index, p.seat)}
                  >
                    <CardView card={p.card} size="small" showIndex={showIndex} />
                    {label}
                  </button>
                );
              })}
            </div>
            <p class="lasttrick__hint">Touchez une carte d'un adversaire pour savoir pourquoi elle a été jouée.</p>
          </>
        ) : (
          <p class="popover__msg">Aucun pli terminé pour l'instant.</p>
        )}
        <div class="popover__actions">
          <button type="button" class="btn btn--quiet" onClick={onClose}>
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}

const chienRevealed = (s: GameState) => s.phase === 'ecart' && (s.contract === 'prise' || s.contract === 'garde');

function status(s: GameState, turn: number | null, chienPending: boolean): string {
  if (turn === null) return '';
  if (chienPending) return ''; // the Continuer arrow says it
  const name = SEAT_NAMES[turn];
  switch (s.phase) {
    case 'bidding':
      return turn === 0 ? 'À vous de parler.' : `${name} parle…`;
    case 'ecart':
      return turn === 0 ? 'Le chien est à vous : faites votre écart.' : `${name} fait son écart…`;
    case 'announce':
      return turn === 0 ? '' : `${name} réfléchit…`;
    case 'play':
      return turn === 0 ? 'À vous de jouer.' : `${name} joue…`;
    default:
      return '';
  }
}

export interface ShownCards {
  title: string;
  cards: CardId[];
}

function NamePlate({ s, seat, turn, onShow }: { s: GameState; seat: number; turn: number | null; onShow: (x: ShownCards) => void }) {
  const bid = [...s.bids].reverse().find((b) => b.seat === seat)?.bid as Bid | undefined;
  const isTaker = s.taker === seat;
  const playing = s.phase === 'play' || s.phase === 'done';
  const poignee = s.poignees.find((p) => p.seat === seat);
  /** Badge tooltips open away from the screen edge nearest the plate. */
  const tip = SEAT_POS[seat] === 'top' ? 'below' : SEAT_POS[seat] === 'right' ? 'above-end' : 'above-start';
  return (
    <div class={`plate plate--${SEAT_POS[seat]}${turn === seat ? ' plate--turn' : ''}${isTaker ? ' plate--taker' : ''}`}>
      <div class="plate__name" title={SEAT_NAMES[seat]}>
        {isTaker && (
          <Badge class="plate__crown" label="Preneur" hint="A remporté l'enchère et joue seul contre les trois autres." tip={tip}>
            <CrownIcon />
          </Badge>
        )}
        <span class="plate__label">{SEAT_NAMES[seat]}</span>
        {s.dealer === seat && (
          <Badge class="plate__dealer" label="Donneur" hint="A distribué cette donne. Le joueur à sa droite parle et entame en premier." tip={tip}>
            D
          </Badge>
        )}
      </div>
      {isTaker && s.contract ? (
        <div class="plate__bid plate__bid--contract">{contractLabel(s.contract)}</div>
      ) : (
        bid && !playing && <div class={`plate__bid${bid === 'passe' ? ' plate__bid--pass' : ''}`}>{bidLabel(bid)}</div>
      )}
      {poignee && (
        <button type="button" class="plate__badge" onClick={() => onShow({ title: `${SEAT_NAMES[seat]} : ${POIGNEE_LABEL[poignee.size].toLowerCase()}`, cards: poignee.cards })}>
          {POIGNEE_LABEL[poignee.size]}
        </button>
      )}
      {isTaker && s.shownEcartTrumps.length > 0 && (
        <button type="button" class="plate__badge" onClick={() => onShow({ title: 'Atouts mis à l’écart', cards: s.shownEcartTrumps })}>
          {s.shownEcartTrumps.length} atout{s.shownEcartTrumps.length > 1 ? 's' : ''} à l'écart
        </button>
      )}
      {isTaker && chienBadge(s) && (
        <button type="button" class="plate__badge" onClick={() => onShow({ title: 'Le chien', cards: s.chien })}>
          Chien
        </button>
      )}
      {isTaker && s.chelemAnnounced && <div class="plate__badge plate__badge--static">Chelem annoncé</div>}
    </div>
  );
}

/** The chien was shown to all (Prise/Garde): it can be looked at again once the écart is made. Only s.chien, never the écart. */
const chienBadge = (s: GameState) =>
  (s.contract === 'prise' || s.contract === 'garde') && (s.phase === 'announce' || s.phase === 'play' || s.phase === 'done');

/** Cards shown to everyone (poignée, discarded trumps, chien), on demand. */
export function CardsPopover({ shown, showIndex, onClose }: { shown: ShownCards; showIndex: ShowIndex; onClose: () => void }) {
  const ref = useDialog<HTMLDivElement>(onClose);
  return (
    <div class="popover-backdrop" onClick={onClose}>
      <div ref={ref} tabIndex={-1} class="popover popover--cards" role="dialog" aria-modal="true" aria-label={shown.title} onClick={(e) => e.stopPropagation()}>
        <p class="popover__msg">{shown.title}</p>
        <div class="popover__cards">
          {shown.cards.map((c) => (
            <CardView key={c} card={c} size="small" showIndex={showIndex} />
          ))}
        </div>
        <div class="popover__actions">
          <button type="button" class="btn btn--quiet" onClick={onClose}>
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}

/** Widest fan, in degrees, and the angle between two neighbouring cards when there is room. */
const FAN_SPREAD = 50;
const FAN_STEP = 3.4;

/**
 * An opponent's hand: a fanned arc of card backs opening towards the centre of the table.
 * Only the number of cards is shown (public information) — never a face.
 */
function Backs({ count, pos }: { count: number; pos: 'top' | 'left' | 'right' }) {
  const step = count > 1 ? Math.min(FAN_STEP, FAN_SPREAD / (count - 1)) : 0;
  const mid = (count - 1) / 2;
  return (
    <div class={`backs backs--${pos}`} role="img" aria-label={`${count} carte${count > 1 ? 's' : ''}`}>
      <div class="backs__fan">
        {Array.from({ length: count }, (_, i) => (
          <img
            key={i}
            class="backs__card"
            src={`${import.meta.env.BASE_URL}cards/back.webp`}
            alt=""
            draggable={false}
            style={{ '--a': `${((i - mid) * step).toFixed(2)}deg` }}
          />
        ))}
      </div>
    </div>
  );
}

export function Table(props: TableProps) {
  const { match, hold, banner, showIndex, onAct, onOpenRule, onCollect, onBannerTap, chienPending, onAckChien, advised, onExplain, canAdvise, onAdvise, onLastTrick, onPlan } =
    props;
  const setShown = props.onShowCards;
  const s = match.current;
  const turn = pendingActor(s);
  const mine = turn === 0;

  const heldTrick = hold ? s.tricks[hold.index] : null;
  const trick = heldTrick ?? (s.phase === 'play' ? s.tricks[s.tricks.length - 1] : null);
  const trickIndex = hold ? hold.index : s.tricks.length - 1;

  const hand = s.hands[0];
  const dealId = `${match.seed}-${match.deals.length}-${match.redeals}`; // the hand fans in once per deal
  let bottom;
  if (mine && s.phase === 'bidding') {
    const allowed = legalActions(s).flatMap((a) => (a.type === 'bid' ? [a.bid] : []));
    bottom = (
      <div class="bottom-stack">
        <BidPanel allowed={allowed} onBid={(bid) => onAct({ type: 'bid', seat: 0, bid })} onOpenRule={onOpenRule} />
        <Hand cards={hand} onOpenRule={onOpenRule} showIndex={showIndex} dealId={dealId} />
      </div>
    );
  } else if (mine && s.phase === 'ecart') {
    bottom = (
      <EcartPanel
        key={`ecart-${s.seed}`}
        hand={hand}
        chien={s.chien}
        onEcart={(cards) => onAct({ type: 'ecart', seat: 0, cards })}
        onOpenRule={onOpenRule}
        showIndex={showIndex}
        advised={advised}
      />
    );
  } else if (mine && s.phase === 'announce') {
    bottom = (
      <div class="bottom-stack">
        <AnnouncePanel kind="chelem" onChelem={(announce) => onAct({ type: 'chelem', seat: 0, announce })} onOpenRule={onOpenRule} />
        <Hand cards={hand} onOpenRule={onOpenRule} showIndex={showIndex} dealId={dealId} />
      </div>
    );
  } else if (mine && s.phase === 'play' && poigneePending(s, 0)) {
    bottom = (
      <AnnouncePanel
        key={`poignee-${s.seed}`}
        kind="poignee"
        hand={hand}
        onPoignee={(cards) => onAct({ type: 'poignee', seat: 0, cards })}
        onOpenRule={onOpenRule}
        showIndex={showIndex}
        advised={advised}
      />
    );
  } else if (mine && s.phase === 'play') {
    bottom = (
      <Hand
        cards={hand}
        trick={s.tricks[s.tricks.length - 1].cards}
        onPlay={(card) => onAct({ type: 'play', seat: 0, card })}
        advised={advised}
        onOpenRule={onOpenRule}
        showIndex={showIndex}
        dealId={dealId}
      />
    );
  } else {
    bottom = <Hand cards={hand} onOpenRule={onOpenRule} showIndex={showIndex} dealId={dealId} />;
  }

  /** A computer took Prise/Garde: its chien sits in the centre, under a caption and (until acknowledged) « Continuer ». */
  const othersChien = chienRevealed(s) && s.taker !== null && s.taker !== 0;
  const continueShown = (!!hold && !hold.sweeping) || chienPending;

  return (
    <div class="rail">
      <div class="felt">
        <div class="seat seat--top">
          <Backs count={s.hands[2].length} pos="top" />
          <NamePlate s={s} seat={2} turn={turn} onShow={setShown} />
        </div>
        <div class="seat seat--left">
          <NamePlate s={s} seat={3} turn={turn} onShow={setShown} />
          <Backs count={s.hands[3].length} pos="left" />
        </div>
        <div class="seat seat--right">
          <NamePlate s={s} seat={1} turn={turn} onShow={setShown} />
          <Backs count={s.hands[1].length} pos="right" />
        </div>
        <div class="center">
          {banner ? (
            <button type="button" class="banner" onClick={onBannerTap}>
              {banner}
            </button>
          ) : (
            <TrickArea
              cards={trick?.cards ?? []}
              winner={heldTrick ? heldTrick.winner : null}
              sweeping={!!hold?.sweeping}
              chien={chienRevealed(s) ? s.chien : null}
              chienLabel={
                othersChien && s.contract && s.taker !== null
                  ? `${SEAT_NAMES[s.taker]} prend (${contractLabel(s.contract)}) : voici le chien.`
                  : undefined
              }
              showIndex={showIndex}
              onTap={onCollect}
              onCardTap={trick && onExplain ? (seat) => onExplain(trickIndex, seat) : undefined}
            />
          )}
          {!banner &&
            (continueShown ? (
              <IconButton
                class={`center__continue${chienPending ? ' center__continue--flow' : ''}`}
                primary
                tip="side"
                label={SHORTCUTS.continuer.label}
                hint={chienPending ? 'Le chien a été montré : poursuivre la donne.' : SHORTCUTS.continuer.hint}
                shortcut={SHORTCUTS.continuer.key}
                keys={SHORTCUTS.continuer.aria}
                icon={<ContinueIcon size="26px" />}
                onClick={chienPending ? onAckChien : onCollect}
              />
            ) : (
              // An invisible copy holds the button's room whenever it is away, so the trick and the chien never move
              // when it comes and goes (it sits in the flow on narrow and short screens; beside the trick it takes no room).
              <div class="center__continue-room" aria-hidden="true">
                <IconButton
                  class={`center__continue${othersChien ? ' center__continue--flow' : ''}`}
                  label={SHORTCUTS.continuer.label}
                  hint=""
                  icon={<ContinueIcon size="26px" />}
                  disabled
                />
              </div>
            ))}
          <p class="center__status" aria-live="polite">
            {heldTrick && heldTrick.winner !== null ? `Pli pour ${heldTrick.winner === 0 ? 'vous' : SEAT_NAMES[heldTrick.winner]}.` : status(s, turn, chienPending)}
          </p>
        </div>
      </div>
      {/* The player's own space, set apart from the shared table: name plate, aids, action panel and hand. */}
      <section class="tray" aria-label="Votre jeu">
        <NamePlate s={s} seat={0} turn={turn} onShow={setShown} />
        <div class="tray__tools" role="group" aria-label="Aides de jeu">
          {onAdvise && (
            <IconButton
              primary
              class="tour-conseil"
              label={SHORTCUTS.conseil.label}
              hint={canAdvise ? SHORTCUTS.conseil.hint : 'Disponible quand c’est à vous de décider.'}
              shortcut={SHORTCUTS.conseil.key}
              keys={SHORTCUTS.conseil.aria}
              icon={<CoachIcon size="24px" />}
              disabled={!canAdvise}
              onClick={onAdvise}
            />
          )}
          <IconButton
            class="tour-plan"
            label={SHORTCUTS.plan.label}
            hint={onPlan ? SHORTCUTS.plan.hint : 'Disponible pendant la donne.'}
            shortcut={SHORTCUTS.plan.key}
            keys={SHORTCUTS.plan.aria}
            icon={<PlanIcon size="24px" />}
            disabled={!onPlan}
            onClick={onPlan}
          />
          {onLastTrick && (
            <IconButton
              label={SHORTCUTS.dernier.label}
              hint={canShowLastTrick(s) ? SHORTCUTS.dernier.hint : 'Disponible après le premier pli.'}
              shortcut={SHORTCUTS.dernier.key}
              keys={SHORTCUTS.dernier.aria}
              icon={<LastTrickIcon size="24px" />}
              disabled={!canShowLastTrick(s)}
              onClick={onLastTrick}
            />
          )}
        </div>
        {bottom}
      </section>
    </div>
  );
}
