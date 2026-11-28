// Builds PWA icons from the Excuse card, centred on the felt-green background.
// Usage: npm run icons
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CARD = join(ROOT, 'public', 'cards', 'EX.webp');
const OUT = join(ROOT, 'public', 'icons');
const FELT = '#1a4a2c';

// cardFraction = card height as a fraction of the icon side.
// Maskable icons keep the card inside the central 80% circle (safe zone).
const ICONS = [
  { file: 'icon-192.png', size: 192, cardFraction: 0.8 },
  { file: 'icon-512.png', size: 512, cardFraction: 0.8 },
  { file: 'maskable-512.png', size: 512, cardFraction: 0.58 },
  { file: 'apple-touch-icon.png', size: 180, cardFraction: 0.8 },
];

mkdirSync(OUT, { recursive: true });
for (const { file, size, cardFraction } of ICONS) {
  const card = await sharp(CARD)
    .resize({ height: Math.round(size * cardFraction) })
    .png()
    .toBuffer();
  await sharp({ create: { width: size, height: size, channels: 3, background: FELT } })
    .composite([{ input: card, gravity: 'center' }])
    .flatten({ background: FELT })
    .removeAlpha()
    .png()
    .toFile(join(OUT, file));
  console.log('wrote', file);
}

// Browser-tab icons: rendered from the simple vector favicon (the card art is unreadable at 16–32 px).
const FAVICON = join(ROOT, 'public', 'favicon.svg');
for (const size of [16, 32, 48]) {
  await sharp(FAVICON, { density: 384 }).resize(size, size).png().toFile(join(OUT, `favicon-${size}.png`));
  console.log('wrote', `favicon-${size}.png`);
}
