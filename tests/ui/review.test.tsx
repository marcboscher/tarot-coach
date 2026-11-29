// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { humanAct, isHumanTurn, nextDeal, stepComputer } from '../../src/app/controller';
import { type Match, newMatch } from '../../src/app/match';
import { DEFAULT_SETTINGS, SETTINGS_KEY } from '../../src/app/settings';
import { save } from '../../src/app/store';
import { NO_DEVIATION, reviewDeal } from '../../src/coach/review';
import { cardName } from '../../src/engine/cards';
import { poigneePending } from '../../src/engine/game';
import { infoSet } from '../../src/knowledge/infoset';
import { decide } from '../../src/strategy/decide';
import { withArticle } from '../../src/strategy/fr';
import { App } from '../../src/ui/App';
import { DealSummary } from '../../src/ui/DealSummary';

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('tarot-coach/names-asked', '1'); // skip the first-launch « Les joueurs » dialog
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const step = (m: Match): Match =>
  m.current.phase === 'redeal' ? nextDeal(m) : isHumanTurn(m) ? humanAct(m, decide(infoSet(m.current, 0)).action) : stepComputer(m);

/** The human is to play a card and her worst legal card is far below the coach's: returns the match, the advice and that card. */
function deviationAvailable() {
  for (let seed = 1; seed < 100; seed++) {
    let m = newMatch(seed, 3);
    for (let guard = 0; guard < 400 && m.current.phase !== 'done'; guard++) {
      const s = m.current;
      if (isHumanTurn(m) && s.phase === 'play' && !poigneePending(s, 0)) {
        const d = decide(infoSet(s, 0));
        const best = d.ranked[0];
        const worst = d.ranked[d.ranked.length - 1];
        if (d.action.type === 'play' && worst.action.type === 'play' && best.score - worst.score > 0.1 * Math.max(1, Math.abs(best.score))) {
          return { m, advised: d.action.card, worst: worst.action.card };
        }
      }
      m = step(m);
    }
  }
  throw new Error('no deviation available');
}

const flagText = /^Le coach aurait joué/;

function playWorst(liveFlags: boolean) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...DEFAULT_SETTINGS, liveFlags }));
  const found = deviationAvailable();
  save(found.m);
  render(<App />);
  fireEvent.click(document.querySelector(`.hand--active [aria-label="${cardName(found.worst)}"]`)!);
  return found;
}

describe('live flag', () => {
  it('after a card against the coach, a toast opens the advice recorded for it, then goes away by itself', async () => {
    const { advised } = playWorst(true);
    expect(screen.getByText(`Le coach aurait joué ${withArticle(advised)}`)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Pourquoi ?' }));
    const panel = screen.getByRole('dialog', { name: 'Conseil' });
    expect(within(panel).getByText(new RegExp(`Jouez ${withArticle(advised)}`))).toBeTruthy();
    expect(screen.queryByText(flagText)).toBeNull();
    fireEvent.click(within(panel).getByRole('button', { name: 'Fermer' }));

    cleanup();
    playWorst(true);
    expect(screen.getByText(flagText)).toBeTruthy();
    await act(() => void vi.advanceTimersByTime(6500));
    expect(screen.queryByText(flagText)).toBeNull();
  });

  it('stays silent when the setting is off (the default)', () => {
    expect(DEFAULT_SETTINGS.liveFlags).toBe(false);
    playWorst(false);
    expect(screen.queryByText(flagText)).toBeNull();
  });
});

describe('Signaler ce conseil', () => {
  it('copies a text block with the seed and the recommended card, then confirms', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    const { m, advised } = deviationAvailable();
    save(m);
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Conseil' }));
    const panel = screen.getByRole('dialog', { name: 'Conseil' });
    await act(async () => {
      fireEvent.click(within(panel).getByRole('button', { name: 'Signaler ce conseil' }));
      for (let i = 0; i < 5; i++) await Promise.resolve(); // the async copy settles
    });
    expect(writeText).toHaveBeenCalledTimes(1);
    const text = (writeText.mock.calls[0] as unknown as [string])[0];
    expect(text).toContain(`Graine de la partie : ${m.seed}`);
    expect(text).toContain(`Conseil : ${advised}`);
    expect(within(panel).getByText('Copié')).toBeTruthy();
  });
});

describe('Votre revue', () => {
  it('in the deal summary: each deviation, or the congratulation', () => {
    const { m: start, worst, advised } = deviationAvailable();
    let m = humanAct(start, { type: 'play', seat: 0, card: worst });
    for (let guard = 0; guard < 400 && m.current.phase !== 'done'; guard++) m = step(m);
    const props = { onNext: () => {}, onScoreSheet: () => {}, onOpenRule: () => {}, showIndex: 'auto' as const };
    render(<DealSummary state={m.current} review={reviewDeal(m, m.deals.length)} {...props} />);
    const section = screen.getByRole('region', { name: 'Votre revue' });
    expect(within(section).getByText(`Vous avez joué ${withArticle(worst)} — le coach conseillait ${withArticle(advised)}`)).toBeTruthy();
    cleanup();
    render(<DealSummary state={m.current} review={{ items: [], summary: NO_DEVIATION }} {...props} />);
    expect(screen.getByText(NO_DEVIATION)).toBeTruthy();
  });
});
