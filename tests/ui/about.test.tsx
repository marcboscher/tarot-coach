// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import { About, REPO_URL } from '../../src/ui/About';

afterEach(cleanup);

describe('About', () => {
  it('shows the copyright, the MIT license and a link to the source on GitHub', () => {
    render(<About onClose={() => {}} />);
    expect(screen.getByText(/© 2026 Marc Boscher\. Code sous licence MIT/)).toBeTruthy();
    expect(screen.getByText(/connaissent déjà les règles de base et veulent progresser/)).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Code source sur GitHub' }) as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe(REPO_URL);
    expect(REPO_URL).toBe('https://github.com/marcboscher/tarot-coach');
    expect(link.getAttribute('rel')).toContain('noopener');
  });
});
