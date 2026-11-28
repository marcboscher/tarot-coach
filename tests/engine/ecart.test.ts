import { describe, expect, it } from 'vitest';
import { ecartRules, validateEcart } from '../../src/engine/ecart';

const t = (n: number) => `T${String(n).padStart(2, '0')}`;

const normal = [
  'S14', 'H14', 'S02', 'S03', 'S04', 'S05', 'S06', 'S07', 'H02', 'H03', 'H04', 'D02',
  'D03', 'C02', 'C03', 'EX', 'T01', 'T21', 'T05', 'T08', 'T10', 'T12', 'T15', 'T18',
];
const forced = [
  'S14', 'H14', 'D14', 'C14', 'S02', 'H02', 'EX',
  ...Array.from({ length: 17 }, (_, i) => t(i === 16 ? 21 : i + 1)),
];

describe('ecartRules', () => {
  it('forbids kings, oudlers and trumps when enough other cards', () => {
    const r = ecartRules(normal);
    expect(r.trumpsRequired).toBe(0);
    for (const c of ['S14', 'H14', 'EX', 'T01', 'T21', 'T05', 'T18']) {
      expect(r.allowed.has(c)).toBe(false);
      expect(r.forbidden[c].rule).toBe('regle.ecart');
    }
    expect(r.forbidden['S14'].message).toBe('On ne peut pas écarter un Roi.');
    expect(r.forbidden['T21'].message).toBe('On ne peut pas écarter un bout (Petit, 21, Excuse).');
    expect(r.forbidden['T05'].message).toBe(
      "Vous ne pouvez écarter un atout que si vous n'avez pas assez d'autres cartes.",
    );
    expect(r.allowed.has('S02')).toBe(true);
  });

  it('allows non-oudler trumps in the forced case', () => {
    const r = ecartRules(forced);
    expect(r.trumpsRequired).toBe(4);
    expect(r.allowed.has('T05')).toBe(true);
    expect(r.allowed.has('S02')).toBe(true);
    expect(r.allowed.has('T21')).toBe(false);
    expect(r.allowed.has('T01')).toBe(false);
  });
});

describe('validateEcart', () => {
  it('accepts 6 valid cards', () => {
    const v = validateEcart(normal, ['S02', 'S03', 'S04', 'S05', 'S06', 'S07']);
    expect(v).toEqual({ ok: true, shownTrumps: [] });
  });

  it('rejects wrong count', () => {
    const v = validateEcart(normal, ['S02', 'S03', 'S04', 'S05', 'S06']);
    expect(v.ok).toBe(false);
    expect(v.error).toBe('Choisissez exactement 6 cartes.');
  });

  it('rejects forbidden card with its message', () => {
    const v = validateEcart(normal, ['S02', 'S03', 'S04', 'S05', 'S06', 'S14']);
    expect(v.ok).toBe(false);
    expect(v.error).toBe('On ne peut pas écarter un Roi.');
  });

  it('rejects duplicates and cards not in hand', () => {
    expect(validateEcart(normal, ['S02', 'S02', 'S04', 'S05', 'S06', 'S07']).error).toBe(
      "Carte invalide pour l'écart.",
    );
    expect(validateEcart(normal, ['S02', 'D13', 'S04', 'S05', 'S06', 'S07']).error).toBe(
      "Carte invalide pour l'écart.",
    );
  });

  it('forced case: 2 low + 4 non-oudler trumps ok, shown sorted descending', () => {
    const v = validateEcart(forced, ['S02', 'H02', 'T03', 'T09', 'T02', 'T04']);
    expect(v.ok).toBe(true);
    expect(v.shownTrumps).toEqual(['T09', 'T04', 'T03', 'T02']);
  });

  it('forced case: using an oudler trump is rejected', () => {
    const v = validateEcart(forced, ['S02', 'H02', 'T03', 'T04', 'T02', 'T21']);
    expect(v.ok).toBe(false);
  });

  it('forced case: keeping a non-trump card while discarding extra trumps is rejected', () => {
    const v = validateEcart(forced, ['S02', 'T03', 'T04', 'T05', 'T06', 'T07']);
    expect(v.ok).toBe(false);
    expect(v.error).toBe('Vous devez écarter d\'abord toutes vos cartes hors atouts et Rois.');
  });
});
