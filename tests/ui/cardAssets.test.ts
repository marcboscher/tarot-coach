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

describe('card colors', () => {
  it('keeps the original color (red suits are red, not grayscale)', async () => {
    const sharp = (await import('sharp')).default;
    for (const id of ['D07', 'H14']) {
      const { data, info } = await sharp(join(DIR, `${id}.webp`)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      let r = 0, b = 0, redish = 0;
      for (let i = 0; i < data.length; i += info.channels) {
        r += data[i]; b += data[i + 2];
        if (data[i] - data[i + 2] > 60) redish++;
      }
      const n = data.length / info.channels;
      expect(r / n - b / n, `${id} mean R-B`).toBeGreaterThan(8);
      expect(redish, `${id} red pixels`).toBeGreaterThan(500);
    }
  });
});
