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

// Browser-tab and header icons: the Excuse's head and shoulders, wearing the coach's mortarboard
// (black board, gold tassel) over his red cap. Rounded square with a thin gilt edge.
const CROP = { left: 70, top: 30, width: 340, height: 340 }; // in EX.webp (480×850)
const HEAD_HAT = `<svg width="340" height="340" viewBox="0 0 340 340"><g transform="rotate(-8 150 70)">
  <path d="M88 92 Q150 128 212 92 L212 70 Q150 104 88 70 Z" fill="#1d1a1c" stroke="#000" stroke-width="2"/>
  <path d="M150 22 L262 64 L150 106 L38 64 Z" fill="#26222a" stroke="#0d0b0d" stroke-width="3" stroke-linejoin="round"/>
  <path d="M150 30 L246 64 L150 98 L54 64 Z" fill="none" stroke="#4a4450" stroke-width="2"/>
  <circle cx="150" cy="64" r="6" fill="#c79a45"/>
  <path d="M150 64 Q205 70 236 80 L240 128" fill="none" stroke="#c79a45" stroke-width="5" stroke-linecap="round"/>
  <path d="M232 126 h16 l-3 22 h-10 z" fill="#c79a45" stroke="#8f6a22" stroke-width="2"/>
</g></svg>`;
const EXCUSE_ICONS = [
  { file: 'favicon-16.png', size: 16 },
  { file: 'favicon-32.png', size: 32 },
  { file: 'favicon-48.png', size: 48 },
  { file: 'brand-96.png', size: 96 }, // header logo (30 px on screen, sharp on 3× displays)
];
for (const { file, size } of EXCUSE_ICONS) {
  const r = Math.round(size * 0.2);
  const hat = await sharp(Buffer.from(HEAD_HAT)).resize(size, size).png().toBuffer();
  const mask = Buffer.from(`<svg width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${r}" fill="#fff"/></svg>`);
  const edge = Buffer.from(
    `<svg width="${size}" height="${size}"><rect x="0.5" y="0.5" width="${size - 1}" height="${size - 1}" rx="${r}" fill="none" stroke="#8f6a22" stroke-width="${Math.max(1, size / 32)}"/></svg>`,
  );
  await sharp(CARD)
    .extract(CROP)
    .resize(size, size)
    .composite([{ input: hat }, { input: mask, blend: 'dest-in' }, { input: edge }])
    .png()
    .toFile(join(OUT, file));
  console.log('wrote', file);
}
