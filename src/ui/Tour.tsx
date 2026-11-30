import { useLayoutEffect, useState } from 'preact/hooks';
import { markTourDone } from '../app/settings';
import { useDialog } from './useDialog';

// First-launch guided tour: a few spotlighted stops on the controls a new player needs to find.
// It does not teach tarot (the « Règles » do that).

export interface TourStep {
  /** CSS selector of the element to spotlight; without one (or when it is missing), the bubble sits in the middle. */
  target?: string;
  title: string;
  text: string;
}

export const TOUR_STEPS: TourStep[] = [
  {
    title: 'Bienvenue',
    text: 'Tarot Coach vous fait jouer au Tarot à quatre, contre l’ordinateur, avec un coach à vos côtés. Le but : progresser à chaque donne en comprenant pourquoi un coup est le bon.',
  },
  {
    target: '.tour-conseil',
    title: 'Le coach',
    text: 'Quand c’est à vous de décider, touchez ce bouton : le coach vous dit quoi faire et pourquoi. La carte conseillée brille dans votre main.',
  },
  {
    target: '.tour-plan',
    title: 'Le plan de jeu',
    text: 'Le plan du coach pour toute la donne : ce que vous visez et comment y arriver. Consultez-le à tout moment, dès les enchères.',
  },
  {
    target: '.tray',
    title: 'Votre jeu',
    text: 'Touchez une carte pour la jouer. Une carte grisée est interdite : touchez-la pour savoir pourquoi. Un appui long sur un bouton affiche son nom.',
  },
  {
    target: '.topbar__actions',
    title: 'Règles et menu',
    text: 'Les règles complètes sont toujours à portée. Le menu permet d’annuler votre dernier coup, de régler le jeu et de revoir cette visite.',
  },
];

const PAD = 6;
const GAP = 12;

type Box = { top: number; left: number; width: number; height: number };

function useTargetBox(selector: string | undefined): Box | null {
  const read = (): Box | null => {
    const r = selector ? document.querySelector(selector)?.getBoundingClientRect() : undefined;
    return r && r.width > 0 ? { top: r.top, left: r.left, width: r.width, height: r.height } : null;
  };
  const [box, setBox] = useState<Box | null>(read);
  const [, setSize] = useState(0); // a resize re-renders even with nothing spotlighted (the bubble is centred on the viewport)
  useLayoutEffect(() => {
    const update = () => {
      setBox(read());
      setSize((n) => n + 1);
    };
    update();
    globalThis.addEventListener?.('resize', update);
    return () => globalThis.removeEventListener?.('resize', update);
  }, [selector]);
  return box;
}

/** A rounded rectangle as an SVG sub-path. */
function hole(x: number, y: number, w: number, h: number, r: number): string {
  const k = Math.min(r, w / 2, h / 2);
  return `M${x + k} ${y}H${x + w - k}A${k} ${k} 0 0 1 ${x + w} ${y + k}V${y + h - k}A${k} ${k} 0 0 1 ${x + w - k} ${y + h}H${x + k}A${k} ${k} 0 0 1 ${x} ${y + h - k}V${y + k}A${k} ${k} 0 0 1 ${x + k} ${y}Z`;
}

export interface TourProps {
  onClose: () => void;
}

/** The tour; finishing or skipping it (button or Escape) marks it done for good. */
export function Tour({ onClose }: TourProps) {
  const [i, setI] = useState(0);
  const finish = () => {
    markTourDone();
    onClose();
  };
  const ref = useDialog<HTMLDivElement>(finish);
  const step = TOUR_STEPS[i];
  const last = i === TOUR_STEPS.length - 1;
  const box = useTargetBox(step.target);

  const vw = globalThis.innerWidth || 1024;
  const vh = globalThis.innerHeight || 768;
  const width = Math.min(340, vw - 24);
  let bubble: Record<string, string>;
  if (!box) bubble = { left: `${(vw - width) / 2}px`, top: '30%' };
  else {
    const left = Math.max(12, Math.min(vw - width - 12, box.left + box.width / 2 - width / 2));
    const below = box.top + box.height / 2 < vh / 2;
    bubble = below ? { left: `${left}px`, top: `${box.top + box.height + PAD + GAP}px` } : { left: `${left}px`, bottom: `${vh - box.top + PAD + GAP}px` };
  }

  return (
    <div class="tour">
      {/* The veil dims everything but the spotlighted control (a hole cut in an SVG, which every browser draws). */}
      <svg class="tour__veil" width={vw} height={vh} aria-hidden="true">
        <path
          fill-rule="evenodd"
          d={`M0 0H${vw}V${vh}H0Z${box ? ` ${hole(box.left - PAD, box.top - PAD, box.width + 2 * PAD, box.height + 2 * PAD, 14)}` : ''}`}
        />
      </svg>
      {box && (
        <div
          class="tour__spot"
          style={{ top: `${box.top - PAD}px`, left: `${box.left - PAD}px`, width: `${box.width + 2 * PAD}px`, height: `${box.height + 2 * PAD}px` }}
        />
      )}
      <div ref={ref} tabIndex={-1} class="tour__bubble" role="dialog" aria-modal="true" aria-labelledby="tour-title" style={{ ...bubble, width: `${width}px` }}>
        <p class="tour__count">
          {i + 1} / {TOUR_STEPS.length}
        </p>
        <h2 id="tour-title" class="tour__title">
          {step.title}
        </h2>
        <p class="tour__text">{step.text}</p>
        <div class="tour__actions">
          {!last && (
            <button type="button" class="btn btn--quiet" onClick={finish}>
              Passer
            </button>
          )}
          {i > 0 && (
            <button type="button" class="btn" onClick={() => setI(i - 1)}>
              Précédent
            </button>
          )}
          <button type="button" class="btn btn--primary" onClick={last ? finish : () => setI(i + 1)}>
            {last ? 'C’est parti' : 'Suivant'}
          </button>
        </div>
      </div>
    </div>
  );
}
