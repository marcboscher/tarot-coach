import { describe, expect, it } from 'vitest';
import { collectPiles, currentWinner, trickWinner } from '../../src/engine/trick';
import type { Played } from '../../src/engine/legality';

const p = (seat: number, card: string): Played => ({ seat, card });

describe('trickWinner', () => {
  it('a trump beats an ace-high suit', () => {
    expect(trickWinner([p(0, 'H14'), p(1, 'T02'), p(2, 'H01'), p(3, 'H10')])).toBe(1);
  });
  it('an off-suit King loses to a led-suit 2', () => {
    expect(trickWinner([p(0, 'H02'), p(1, 'S14'), p(2, 'D14'), p(3, 'C14')])).toBe(0);
  });
  it('the highest trump wins among trumps', () => {
    expect(trickWinner([p(0, 'T05'), p(1, 'T12'), p(2, 'T03'), p(3, 'H14')])).toBe(1);
  });
  it('Excuse led: the next card sets the suit', () => {
    expect(trickWinner([p(2, 'EX'), p(3, 'H02'), p(0, 'H10'), p(1, 'S14')])).toBe(0);
  });
  it('Excuse never wins by default', () => {
    expect(trickWinner([p(0, 'H02'), p(1, 'EX'), p(2, 'S14'), p(3, 'H03')])).toBe(3);
  });
  it('Excuse wins when excuseWins is set (chelem last trick)', () => {
    expect(trickWinner([p(1, 'EX'), p(2, 'H02'), p(3, 'T05'), p(0, 'H14')], { excuseWins: true })).toBe(1);
  });
});

const filler = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    cards: [p(0, `H0${(i % 9) + 1}`), p(1, `D0${(i % 9) + 1}`), p(2, `C0${(i % 9) + 1}`), p(3, `S0${(i % 9) + 1}`)],
    winner: 0,
  }));

describe('collectPiles', () => {
  it('Excuse by a defender on trick 5 won by the taker: it stays with the defense, taker is owed 0.5', () => {
    const tricks = [
      ...filler(4),
      { cards: [p(1, 'EX'), p(2, 'H02'), p(3, 'H03'), p(0, 'H10')], winner: 0 },
      ...filler(13),
    ];
    const r = collectPiles(tricks, 0, { chelemAnnounced: false });
    expect(r.defense).toContain('EX');
    expect(r.taker).not.toContain('EX');
    expect(r.excuseAdjust).toEqual({ taker: 0.5, defense: -0.5 });
  });

  it('Excuse by the taker won by the defense: it stays with the taker, defense is owed 0.5', () => {
    const tricks = [
      { cards: [p(0, 'EX'), p(1, 'H02'), p(2, 'H03'), p(3, 'H10')], winner: 3 },
      ...filler(17),
    ];
    const r = collectPiles(tricks, 0, { chelemAnnounced: false });
    expect(r.taker).toContain('EX');
    expect(r.excuseAdjust).toEqual({ taker: -0.5, defense: 0.5 });
  });

  it('no adjustment when the owner side also wins the trick', () => {
    const tricks = [
      { cards: [p(1, 'EX'), p(2, 'H02'), p(3, 'H03'), p(0, 'H10')], winner: 2 },
      ...filler(17),
    ];
    const r = collectPiles(tricks, 0, { chelemAnnounced: false });
    expect(r.defense).toContain('EX');
    expect(r.excuseAdjust).toEqual({ taker: 0, defense: 0 });
  });

  it('Excuse on trick 18 goes to the winner side, no adjustment', () => {
    const tricks = [
      ...filler(17),
      { cards: [p(0, 'H02'), p(1, 'EX'), p(2, 'H03'), p(3, 'H10')], winner: 3 },
    ];
    const r = collectPiles(tricks, 0, { chelemAnnounced: false });
    expect(r.defense).toContain('EX');
    expect(r.taker).not.toContain('EX');
    expect(r.excuseAdjust).toEqual({ taker: 0, defense: 0 });
  });

  it('Excuse on trick 18 during a chelem stays with its owner side', () => {
    const tricks = [
      ...filler(17),
      { cards: [p(0, 'EX'), p(1, 'H02'), p(2, 'H03'), p(3, 'H10')], winner: 0 },
    ];
    const r = collectPiles(tricks, 0, { chelemAnnounced: true });
    expect(r.taker).toContain('EX');
    expect(r.excuseAdjust).toEqual({ taker: 0, defense: 0 });
  });

  it('every other card goes to the winner side', () => {
    const r = collectPiles(
      [{ cards: [p(0, 'H02'), p(1, 'H03'), p(2, 'H04'), p(3, 'H05')], winner: 2 }],
      0,
      { chelemAnnounced: false },
    );
    expect(r.defense.sort()).toEqual(['H02', 'H03', 'H04', 'H05']);
    expect(r.taker).toEqual([]);
  });
});

describe('currentWinner', () => {
  it('is null for an empty or Excuse-only trick', () => {
    expect(currentWinner([])).toBeNull();
    expect(currentWinner([p(2, 'EX')])).toBeNull();
  });
  it('ignores a leading Excuse', () => {
    expect(currentWinner([p(2, 'EX'), p(3, 'H02')])).toBe(3);
  });
  it('tracks the winner of a partial trick', () => {
    expect(currentWinner([p(0, 'H10')])).toBe(0);
    expect(currentWinner([p(0, 'H10'), p(1, 'H12'), p(2, 'S14')])).toBe(1);
    expect(currentWinner([p(0, 'H10'), p(1, 'T02')])).toBe(1);
  });
});
