import { describe, it, expect } from 'vitest';
import {
  ALL_CARDS, suitOf, rankOf, points, isOudler, isTrump, isKing, cardName, sortHand, isPetitSec,
} from '../../src/engine/cards';

describe('cards', () => {
  it('has 78 unique cards totalling 91 points', () => {
    expect(ALL_CARDS.length).toBe(78);
    expect(new Set(ALL_CARDS).size).toBe(78);
    expect(ALL_CARDS.reduce((s, c) => s + points(c), 0)).toBe(91);
  });
  it('points', () => {
    for (const c of ['T01', 'T21', 'EX', 'S14', 'H14', 'D14', 'C14']) expect(points(c)).toBe(4.5);
    expect(points('H13')).toBe(3.5);
    expect(points('H12')).toBe(2.5);
    expect(points('H11')).toBe(1.5);
    expect(points('H01')).toBe(0.5);
    expect(points('T10')).toBe(0.5);
    expect(points('D07')).toBe(0.5);
  });
  it('predicates', () => {
    expect(suitOf('H14')).toBe('H');
    expect(suitOf('T05')).toBe('T');
    expect(suitOf('EX')).toBe('E');
    expect(rankOf('H14')).toBe(14);
    expect(rankOf('T21')).toBe(21);
    expect(rankOf('EX')).toBe(0);
    expect(isOudler('T01') && isOudler('T21') && isOudler('EX')).toBe(true);
    expect(isOudler('T02')).toBe(false);
    expect(isTrump('T03')).toBe(true);
    expect(isTrump('EX')).toBe(false);
    expect(isKing('C14')).toBe(true);
    expect(isKing('C13')).toBe(false);
  });
  it('cardName', () => {
    expect(cardName('H14')).toBe('Roi de Cœur');
    expect(cardName('S12')).toBe('Cavalier de Pique');
    expect(cardName('D07')).toBe('7 de Carreau');
    expect(cardName('T01')).toBe('Petit');
    expect(cardName('T21')).toBe("21 d'atout");
    expect(cardName('T14')).toBe("14 d'atout");
    expect(cardName('EX')).toBe('Excuse');
    expect(cardName('C01')).toBe('As de Trèfle');
    expect(cardName('C13')).toBe('Dame de Trèfle');
    expect(cardName('C11')).toBe('Valet de Trèfle');
  });
  it('sortHand', () => {
    expect(sortHand(['D05', 'C14', 'T03', 'EX', 'H02', 'S09', 'T20', 'S10'])).toEqual(
      ['EX', 'T20', 'T03', 'S10', 'S09', 'H02', 'C14', 'D05'],
    );
  });
  it('isPetitSec', () => {
    const base = ['T01', 'H02', 'H03', 'S04'];
    expect(isPetitSec(base)).toBe(true);
    expect(isPetitSec([...base, 'EX'])).toBe(false);
    expect(isPetitSec([...base, 'T05'])).toBe(false);
    expect(isPetitSec(['H02'])).toBe(false);
  });
});
