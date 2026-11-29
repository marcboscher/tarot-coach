import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { CardId } from '../engine/cards';
import { type Forbidden, type Played, legalPlays } from '../engine/legality';
import type { RuleId } from '../rules/rulebook';
import { CardView, type ShowIndex } from './CardView';
import { launchFrom, reducedMotion } from './flight';
import { RulePopover } from './RulePopover';

/** Minimum visible width of each overlapped card (touch target). */
export const MIN_STRIP = 44;
const CARD_RATIO = 850 / 480;

export interface HandProps {
  cards: CardId[];
  /** Cards already in the current trick: given (with `onPlay`) when it is the player's turn to play. */
  trick?: Played[];
  onPlay?: (card: CardId) => void;
  /** Selection mode (écart, poignée): forbidden cards and the current selection. */
  forbidden?: Record<CardId, Forbidden>;
  selected?: ReadonlySet<CardId>;
  onToggle?: (card: CardId) => void;
  /** Cards to mark (e.g. the chien cards just taken into the hand). */
  marked?: ReadonlySet<CardId>;
  /** The coach's recommended card(s): they glow (not a selection). */
  advised?: ReadonlySet<CardId>;
  onOpenRule: (id: RuleId) => void;
  showIndex: ShowIndex;
  /** The deal this hand belongs to: the cards fan in the first time a deal's hand is shown. */
  dealId?: string;
}

/**
 * Card width from the viewport: large on a tablet, never so tall that the table runs out of room.
 * A phone in landscape is very short: a slightly narrower card keeps 18 cards on one row with a ≥ 44 px strip each.
 */
export function handCardWidth(vw: number, vh: number): number {
  const min = vh < 480 && vw > vh ? 56 : 64;
  return Math.round(Math.min(116, Math.max(min, Math.min(vw * 0.12, vh * 0.113))));
}

/** Fewest rows such that every card keeps at least MIN_STRIP px visible; then the step between cards. */
export function handLayout(n: number, width: number, cardW: number): { rows: number; perRow: number; step: number } {
  for (let rows = 1; ; rows++) {
    const perRow = Math.ceil(n / rows);
    if (perRow <= 1) return { rows, perRow, step: cardW };
    const step = (width - cardW) / (perRow - 1);
    if (step >= MIN_STRIP || rows >= 4) return { rows, perRow, step: Math.floor(Math.min(step, cardW * 0.8)) };
  }
}

/** The fan's pivot sits this far below a card's top, in card heights (see .hand__slot's transform-origin). */
const FAN_PIVOT = 1.3;

/**
 * Tilt of the outermost cards of a one-row fan, in degrees: gentle with many cards,
 * and never so wide that the end cards swing out of the tray (`spare` px free on each side of the row).
 */
export function fanTilt(n: number, cardW: number, spare: number): number {
  if (n < 2) return 0;
  const wanted = ((n - 1) / 2) * Math.min(1.2, 14 / n);
  const reach = cardW * CARD_RATIO * FAN_PIVOT;
  const allowed = (Math.asin(Math.min(1, Math.max(0, spare) / reach)) * 180) / Math.PI;
  return Math.min(wanted, allowed);
}

function useViewport(ref: { current: HTMLElement | null }): { width: number; vw: number; vh: number } {
  const read = () => ({
    width: ref.current?.clientWidth || globalThis.innerWidth || 1024,
    vw: globalThis.innerWidth || 1024,
    vh: globalThis.innerHeight || 768,
  });
  const [size, setSize] = useState(read);
  useLayoutEffect(() => {
    const update = () => setSize(read());
    update();
    globalThis.addEventListener?.('resize', update);
    const RO = (globalThis as { ResizeObserver?: typeof ResizeObserver }).ResizeObserver;
    const ro = RO && ref.current ? new RO(update) : null;
    if (ro && ref.current) ro.observe(ref.current);
    return () => {
      globalThis.removeEventListener?.('resize', update);
      ro?.disconnect();
    };
  }, []);
  return size;
}

/** Room the tray leaves on each side of the hand, which the end cards of a fan may swing into. */
const TRAY_MARGIN = 6;

/** Deal animation: per-card stagger and duration (see hand.css), then the class is dropped. */
const DEAL_STAGGER_MS = 22;
const DEAL_CARD_MS = 260;
let lastDealt: string | null = null;

/** True while the hand of a deal not yet shown is fanning in (once per deal, whatever panel shows it). */
function useDealing(dealId: string | undefined, count: number): boolean {
  const [dealing, setDealing] = useState<string | null>(null);
  useLayoutEffect(() => {
    if (dealId === undefined || dealId === lastDealt) return;
    lastDealt = dealId;
    setDealing(dealId);
    const t = setTimeout(() => setDealing(null), count * DEAL_STAGGER_MS + DEAL_CARD_MS + 60);
    return () => clearTimeout(t);
  }, [dealId]);
  return dealing !== null && dealing === dealId;
}

/** The hand closing up after cards leave it: short, so it never lags behind play. */
export const CLOSE_UP_MS = 200;

type Snapshot = Map<string, { x: number; y: number; t: string }>;

/** Position on the page from the offset chain: layout only, unaffected by the fan's rotation or any animation. */
function layoutPos(el: HTMLElement): { x: number; y: number } {
  let x = 0;
  let y = 0;
  for (let e: HTMLElement | null = el; e; e = e.offsetParent as HTMLElement | null) {
    x += e.offsetLeft;
    y += e.offsetTop;
  }
  return { x, y };
}

/**
 * Where the player's cards last were. Shared by every Hand, because a panel change (the écart validated,
 * the chelem question answered) swaps one Hand for another while the cards stay.
 */
let lastHand: Snapshot = new Map();

/**
 * When cards leave the hand (and none arrive), the others glide to their new place and tilt instead of jumping (FLIP).
 */
function useCloseUp(ref: { current: HTMLElement | null }) {
  useLayoutEffect(() => {
    const slots = [...(ref.current?.querySelectorAll<HTMLElement>('.hand__slot') ?? [])];
    const now: Snapshot = new Map(slots.map((el) => [el.dataset.card ?? '', { ...layoutPos(el), t: el.style.transform }]));
    const before = lastHand;
    lastHand = now;
    const removed = [...before.keys()].some((c) => !now.has(c));
    const added = [...now.keys()].some((c) => !before.has(c));
    if (!removed || added || reducedMotion()) return;
    for (const el of slots) {
      const b = before.get(el.dataset.card ?? '');
      const n = now.get(el.dataset.card ?? '');
      if (!b || !n || typeof el.animate !== 'function') continue;
      const dx = b.x - n.x;
      const dy = b.y - n.y;
      if (!dx && !dy && b.t === n.t) continue;
      el.animate(
        [
          { translate: `${dx}px ${dy}px`, transform: b.t },
          { translate: '0px 0px', transform: n.t },
        ],
        { duration: CLOSE_UP_MS, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' },
      );
    }
  });
}

export function Hand({ cards, trick, onPlay, forbidden, selected, onToggle, marked, advised, onOpenRule, showIndex, dealId }: HandProps) {
  const ref = useRef<HTMLDivElement>(null);
  const { width, vw, vh } = useViewport(ref);
  const [explain, setExplain] = useState<Forbidden | null>(null);
  const dealing = useDealing(dealId, cards.length);
  useCloseUp(ref);

  const interactive = !!(onPlay || onToggle);
  const blocked: Record<CardId, Forbidden> = forbidden ?? (onPlay && trick ? legalPlays(cards, trick).forbidden : {});

  const cardW = handCardWidth(vw, vh);
  const { rows, perRow, step } = handLayout(cards.length, width - 8, cardW);
  const rowList = Array.from({ length: rows }, (_, r) => cards.slice(r * perRow, (r + 1) * perRow)).filter((r) => r.length);

  const tap = (c: CardId) => {
    if (blocked[c]) setExplain(blocked[c]);
    else if (onToggle) onToggle(c);
    else if (onPlay) {
      launchFrom(c, ref.current?.querySelector(`[data-card="${c}"] .card`));
      onPlay(c);
    }
  };

  return (
    <div
      ref={ref}
      class={`hand${interactive ? ' hand--active' : ''}${dealing ? ' hand--dealing' : ''}`}
      style={{ '--card-w-hand': `${cardW}px`, '--hand-row-overlap': `${Math.round(cardW * CARD_RATIO * 0.42)}px`, '--hand-rows': rowList.length }}
    >
      {rowList.map((row, r) => (
        <div class="hand__row" key={r}>
          {row.map((c, i) => {
            const mid = (row.length - 1) / 2;
            const spare = (width - ((row.length - 1) * step + cardW)) / 2 + TRAY_MARGIN;
            const tilt = rows === 1 && mid > 0 ? ((i - mid) / mid) * fanTilt(row.length, cardW, spare) : 0;
            const lift = rows === 1 ? Math.abs(i - mid) ** 2 * Math.min(0.9, 10 / row.length ** 1.5) : 0;
            return (
              <div
                key={c}
                data-card={c}
                class={`hand__slot${marked?.has(c) ? ' hand__slot--marked' : ''}${advised?.has(c) ? ' hand__slot--advised' : ''}`}
                style={{
                  marginLeft: i === 0 ? 0 : `${step - cardW}px`,
                  transform: `translateY(${lift}px) rotate(${tilt}deg)`,
                  '--deal-i': r * perRow + i,
                  '--deal-dx': `${Math.round((mid - i) * step)}px`,
                }}
              >
                <CardView
                  card={c}
                  size="hand"
                  showIndex={showIndex}
                  dimmed={interactive && !!blocked[c]}
                  selected={selected ? selected.has(c) : undefined}
                  onTap={interactive ? () => tap(c) : undefined}
                />
              </div>
            );
          })}
        </div>
      ))}
      {explain && <RulePopover forbidden={explain} onOpenRule={onOpenRule} onClose={() => setExplain(null)} />}
    </div>
  );
}
