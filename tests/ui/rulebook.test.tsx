// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import { RULEBOOK, RULE_IDS } from '../../src/rules/rulebook';
import { LEARN_LINKS, RuleBody, Rulebook } from '../../src/ui/Rulebook';

afterEach(cleanup);

describe('Rulebook screen', () => {
  it('opens with the intro and links to learn the game from scratch, in a new tab', () => {
    render(<Rulebook onClose={() => {}} />);
    expect(screen.getByText(/supposent que vous connaissez déjà le principe du Tarot/)).toBeTruthy();
    expect(LEARN_LINKS.length).toBeGreaterThanOrEqual(1);
    expect(LEARN_LINKS.length).toBeLessThanOrEqual(3);
    for (const l of LEARN_LINKS) {
      const a = screen.getByRole('link', { name: l.title });
      expect(a.getAttribute('href')).toBe(l.url);
      expect(a.getAttribute('target')).toBe('_blank');
      expect(a.getAttribute('rel')).toContain('noopener');
    }
  });

  it('the contents list every rule once, in groups, and fold behind « Sommaire »', () => {
    render(<Rulebook onClose={() => {}} />);
    const nav = screen.getByRole('navigation', { name: 'Sommaire' });
    const hrefs = within(nav)
      .getAllByRole('link')
      .map((a) => a.getAttribute('href'));
    expect([...hrefs].sort()).toEqual(RULE_IDS.map((id) => `#${id}`).sort());
    for (const s of RULEBOOK) expect(within(nav).getByRole('link', { name: s.title })).toBeTruthy();

    const toggle = within(nav).getByRole('button', { name: /Sommaire/ });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    // Choosing a rule folds the contents and marks the rule as the current one.
    fireEvent.click(within(nav).getByRole('link', { name: RULEBOOK[8].title }));
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(within(nav).getByRole('link', { name: RULEBOOK[8].title }).getAttribute('aria-current')).toBe('location');
    expect(toggle.textContent).toContain(RULEBOOK[8].title);
  });

  it('boxes an example paragraph together with the list that follows it', () => {
    render(<RuleBody body={'Une règle.\n\n**Exemples :**\n- un\n- deux\n\nSuite.'} />);
    const box = document.querySelector('.rule__example')!;
    expect(box.textContent).toContain('Exemples');
    expect(box.querySelectorAll('li')).toHaveLength(2);
    expect(box.textContent).not.toContain('Suite');
    expect(document.querySelectorAll('.rule__example')).toHaveLength(1);
  });
});
