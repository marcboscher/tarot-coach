import { describe, expect, it } from 'vitest';
import { handPoints } from '../../src/strategy/handEval';

import { STRONG, WEAK } from './hands';

const sum = (lines: { pts: number }[]) => lines.reduce((s, l) => s + l.pts, 0);
const pts = (r: ReturnType<typeof handPoints>, label: string) => r.lines.find((l) => l.label === label)?.pts;

describe('handPoints (Scale A)', () => {
  it('scores the strong hand component by component', () => {
    const r = handPoints(STRONG);
    expect(pts(r, 'Le 21')).toBe(10);
    expect(pts(r, "L'Excuse")).toBe(7);
    expect(pts(r, 'Petit (7 atouts ou plus)')).toBe(8);
    expect(pts(r, '10 atouts × 2')).toBe(20);
    expect(pts(r, '6 gros atouts')).toBe(12);
    expect(pts(r, '6 gros atouts en séquence')).toBe(6);
    expect(pts(r, 'Roi de Cœur')).toBe(6);
    expect(pts(r, 'Dame de Cœur')).toBe(3);
    expect(pts(r, 'Mariage Cœur')).toBe(1);
    expect(pts(r, 'Roi de Pique')).toBe(6);
    expect(pts(r, 'Longue à Cœur (5 cartes)')).toBe(5);
    expect(r.total).toBe(84);
    // two voids (5 + 5) and a doubleton (1)
    expect(r.withShape).toBe(95);
  });

  it('lines sum to the total', () => {
    for (const h of [STRONG, WEAK]) {
      const r = handPoints(h);
      expect(sum(r.lines)).toBe(r.total);
    }
  });

  it('weak hand scores only its trumps', () => {
    expect(handPoints(WEAK).total).toBe(8);
  });

  it('values the Petit by trump length', () => {
    const fill = ['S01', 'S02', 'S03', 'S04', 'H01', 'H02', 'H03', 'H04', 'D01', 'D02', 'D03', 'D04', 'C01'];
    const petit = (n: number) => handPoints(['T01', ...['T02', 'T03', 'T04', 'T05', 'T06', 'T07'].slice(0, n - 1), ...fill]).lines.find((l) => l.label.startsWith('Petit'));
    expect(petit(7)?.pts).toBe(8);
    expect(petit(6)?.pts).toBe(7);
    expect(petit(5)?.pts).toBe(6);
    expect(petit(4)).toEqual({ label: 'Petit (4 atouts ou moins)', pts: 0 });
  });

  it('counts sequence bonus only for adjacent big trumps, and minor honours', () => {
    const r = handPoints(['T21', 'T19', 'T18', 'T16', 'S12', 'S11', 'D02', 'D03', 'D04', 'D05', 'D06', 'D07', 'D08', 'C02', 'C03', 'H02', 'H03', 'H04']);
    expect(pts(r, '4 gros atouts')).toBe(8);
    expect(pts(r, '2 gros atouts en séquence')).toBe(2);
    expect(pts(r, 'Cavalier de Pique')).toBe(2);
    expect(pts(r, 'Valet de Pique')).toBe(1);
    expect(pts(r, 'Longue à Carreau (7 cartes)')).toBe(9);
  });
});
