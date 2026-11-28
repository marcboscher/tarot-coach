import { describe, expect, it } from 'vitest';
import { POIGNEE, availablePoignees, defaultPoigneeSelection, validatePoignee } from '../../src/engine/poignee';

const t = (n: number) => `T${String(n).padStart(2, '0')}`;
const trumps = (n: number) => Array.from({ length: n }, (_, i) => t(i + 1));
const fill = ['S02', 'H03', 'D04', 'C05'];

describe('POIGNEE', () => {
  it('has the official sizes and bonuses', () => {
    expect(POIGNEE.simple).toEqual({ trumps: 10, bonus: 20 });
    expect(POIGNEE.double).toEqual({ trumps: 13, bonus: 30 });
    expect(POIGNEE.triple).toEqual({ trumps: 15, bonus: 40 });
  });
});

describe('availablePoignees', () => {
  it('9 trumps: none', () => expect(availablePoignees(trumps(9))).toEqual([]));
  it('11 trumps: simple', () => expect(availablePoignees([...trumps(11), ...fill])).toEqual(['simple']));
  it('13 trumps: simple and double', () => expect(availablePoignees(trumps(13))).toEqual(['simple', 'double']));
  it('15 trumps: all three', () => expect(availablePoignees(trumps(15))).toEqual(['simple', 'double', 'triple']));
  it('9 trumps + Excuse: simple', () => expect(availablePoignees([...trumps(9), 'EX'])).toEqual(['simple']));
  it('Excuse alone does not add a size', () => expect(availablePoignees([...trumps(8), 'EX'])).toEqual([]));
});

describe('validatePoignee', () => {
  const hand11 = [...trumps(11), ...fill];
  it('10 of 11 trumps is a valid simple', () => {
    expect(validatePoignee(hand11, trumps(10))).toEqual({ ok: true, size: 'simple' });
  });
  it('13 and 15 map to double and triple', () => {
    expect(validatePoignee(trumps(13), trumps(13)).size).toBe('double');
    expect(validatePoignee(trumps(15), trumps(15)).size).toBe('triple');
  });
  it('9 trumps + Excuse: all must be shown', () => {
    const hand = [...trumps(9), 'EX', ...fill];
    expect(validatePoignee(hand, [...trumps(9), 'EX'])).toEqual({ ok: true, size: 'simple' });
    expect(validatePoignee(hand, trumps(9)).ok).toBe(false);
  });
  it('Excuse shown while a trump is hidden is refused', () => {
    const hand = [...trumps(10), 'EX'];
    const r = validatePoignee(hand, [...trumps(9), 'EX']);
    expect(r.ok).toBe(false);
    expect(r.error).toBe("Vous ne pouvez montrer l'Excuse que si vous montrez tous vos atouts.");
  });
  it('wrong count is refused', () => {
    const r = validatePoignee(hand11, trumps(11));
    expect(r).toEqual({ ok: false, error: 'Une poignée se montre avec exactement 10, 13 ou 15 atouts.' });
  });
  it('invalid cards are refused', () => {
    const err = 'Carte invalide pour la poignée.';
    expect(validatePoignee(hand11, [...trumps(9), 'S02']).error).toBe(err);
    expect(validatePoignee(hand11, [...trumps(9), t(12)]).error).toBe(err);
    expect(validatePoignee(hand11, [...trumps(9), 'T09']).error).toBe(err);
  });
});

describe('defaultPoigneeSelection', () => {
  it('picks the lowest trumps, sorted descending', () => {
    const hand = [t(21), t(18), t(15), t(12), t(10), t(9), t(7), t(5), t(4), t(3), t(2), t(1)];
    expect(defaultPoigneeSelection(hand, 'simple')).toEqual(
      [t(10), t(9), t(7), t(5), t(4), t(3), t(2), t(1), t(12), t(15)].sort().reverse(),
    );
  });
  it('does not include the Excuse when trumps suffice', () => {
    expect(defaultPoigneeSelection([...trumps(10), 'EX'], 'simple')).not.toContain('EX');
  });
  it('adds the Excuse last when needed', () => {
    const sel = defaultPoigneeSelection([...trumps(9), 'EX'], 'simple');
    expect(sel).toHaveLength(10);
    expect(sel[9]).toBe('EX');
    expect(sel[0]).toBe('T09');
  });
  it('throws when the size is not available', () => {
    expect(() => defaultPoigneeSelection(trumps(10), 'double')).toThrow();
  });
});
