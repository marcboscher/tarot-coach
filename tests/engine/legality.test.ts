import { describe, it, expect } from 'vitest';
import { legalPlays, ledSuit, type Played } from '../../src/engine/legality';

const t = (...cards: string[]): Played[] => cards.map((card, i) => ({ seat: i + 1, card }));
const sorted = (a: string[]) => [...a].sort();

describe('legalPlays', () => {
  it('empty trick: all cards legal', () => {
    const hand = ['H05', 'T03', 'S02'];
    const r = legalPlays(hand, []);
    expect(sorted(r.legal)).toEqual(sorted(hand));
    expect(r.forbidden).toEqual({});
  });

  it('only the Excuse in the trick: all legal', () => {
    const hand = ['H05', 'T03', 'S02'];
    expect(ledSuit(t('EX'))).toBeNull();
    expect(sorted(legalPlays(hand, t('EX')).legal)).toEqual(sorted(hand));
  });

  it('ledSuit skips the Excuse and reports trumps as T', () => {
    expect(ledSuit([])).toBeNull();
    expect(ledSuit(t('EX', 'D04'))).toBe('D');
    expect(ledSuit(t('T08'))).toBe('T');
  });

  it('must follow suit', () => {
    const r = legalPlays(['H05', 'T03', 'S02', 'EX'], t('H10'));
    expect(sorted(r.legal)).toEqual(['EX', 'H05']);
    expect(r.forbidden.S02).toEqual({ rule: 'regle.fournir', message: 'Vous devez fournir à Cœur.' });
    expect(r.forbidden.T03.rule).toBe('regle.fournir');
    expect(r.forbidden.EX).toBeUndefined();
  });

  it('no suit: must trump', () => {
    const r = legalPlays(['T03', 'T10', 'S02', 'EX'], t('H10'));
    expect(sorted(r.legal)).toEqual(['EX', 'T03', 'T10']);
    expect(r.forbidden.S02).toEqual({
      rule: 'regle.couper',
      message: "Vous n'avez plus de Cœur : vous devez couper avec un atout.",
    });
  });

  it('no suit, trump already in trick: must overtrump', () => {
    const r = legalPlays(['T03', 'T10', 'S02', 'EX'], t('H10', 'T08'));
    expect(sorted(r.legal)).toEqual(['EX', 'T10']);
    expect(r.forbidden.T03.rule).toBe('regle.monter');
    expect(r.forbidden.T03.message).toContain('le 8');
    expect(r.forbidden.S02.rule).toBe('regle.couper');
  });

  it('no suit, cannot overtrump: any trump (pisser)', () => {
    const r = legalPlays(['T03', 'T10'], t('H10', 'T12'));
    expect(sorted(r.legal)).toEqual(['T03', 'T10']);
    expect(r.forbidden).toEqual({});
  });

  it('trump led: must overtrump even if partner winning', () => {
    const r = legalPlays(['T05', 'T11', 'S02'], t('T08'));
    expect(r.legal).toEqual(['T11']);
    expect(r.forbidden.T05.rule).toBe('regle.monter');
    expect(r.forbidden.S02).toEqual({
      rule: 'regle.fournir',
      message: "L'entame est atout : vous devez jouer atout.",
    });
  });

  it('trump led, only lower trumps: they are legal', () => {
    const r = legalPlays(['T05', 'S02'], t('T08'));
    expect(r.legal).toEqual(['T05']);
    expect(r.forbidden.S02.rule).toBe('regle.fournir');
  });

  it('trump led, no trumps: everything legal', () => {
    const hand = ['S02', 'H03'];
    expect(sorted(legalPlays(hand, t('T08')).legal)).toEqual(sorted(hand));
  });

  it('led suit, no spades and no trumps: everything legal', () => {
    const hand = ['H02', 'D03', 'C04'];
    const r = legalPlays(hand, t('S09'));
    expect(sorted(r.legal)).toEqual(sorted(hand));
    expect(r.forbidden).toEqual({});
  });

  it('Excuse is always legal when held', () => {
    for (const trick of [t('T08'), t('H10'), t('H10', 'T08'), []]) {
      const r = legalPlays(['EX', 'T05', 'H02'], trick);
      expect(r.legal).toContain('EX');
      expect(r.forbidden.EX).toBeUndefined();
    }
  });
});
