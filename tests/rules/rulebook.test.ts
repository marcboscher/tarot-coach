import { describe, it, expect } from 'vitest';
import { RULEBOOK, RULE_IDS, rule } from '../../src/rules/rulebook';

describe('rulebook', () => {
  it('has exactly one section per RuleId, in order', () => {
    expect(RULEBOOK.map((s) => s.id)).toEqual([...RULE_IDS]);
    expect(new Set(RULEBOOK.map((s) => s.id))).toEqual(new Set(RULE_IDS));
    expect(RULE_IDS.length).toBe(18);
  });
  it('has non-empty titles and bodies and an FFT source', () => {
    for (const s of RULEBOOK) {
      expect(s.title.trim()).not.toBe('');
      expect(s.body.trim()).not.toBe('');
      expect(s.source).toContain('FFT');
    }
  });
  it('rule() returns the matching section', () => {
    for (const id of RULE_IDS) expect(rule(id).id).toBe(id);
  });
  it('states the key values', () => {
    const all = RULEBOOK.map((s) => s.body).join('\n');
    for (const v of ['56', '51', '41', '36', '×6', '+400', '+200', '−200', '(25 + écart', '4,5', '3,5', '2,5', '1,5', '0,5', '91']) {
      expect(all).toContain(v);
    }
    expect(rule('regle.poignee').body).toContain('20');
    expect(rule('regle.poignee').body).toContain('40');
    expect(rule('regle.petit-au-bout').body).toContain('10');
  });

  it('calls the ×1 contract « Petite »; « Prise » appears only in the note explaining the two names', () => {
    const text = RULEBOOK.map((r) => `${r.title}\n${r.body}`).join('\n');
    const note = text.split('\n').filter((line) => line.startsWith('**Petite ou Prise ?**'));
    expect(note).toHaveLength(1);
    const rest = text.split('\n').filter((line) => !line.startsWith('**Petite ou Prise ?**')).join('\n');
    expect(rest).not.toMatch(/\bPrise\b/);
    expect(rest).toMatch(/\bPetite\b/);
  });
});
