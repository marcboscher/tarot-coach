import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ALL_CARDS } from '../../src/engine/cards';

const DIR = join(__dirname, '../../public/cards');

describe('card assets', () => {
  it('has an image for every card and the back', () => {
    const missing = [...ALL_CARDS, 'back'].filter((id) => !existsSync(join(DIR, `${id}.webp`)));
    expect(missing).toEqual([]);
  });
  it('stays under 6 MB in total', () => {
    const total = readdirSync(DIR).reduce((n, f) => n + statSync(join(DIR, f)).size, 0);
    expect(total).toBeLessThan(6 * 1024 * 1024);
  });
});
