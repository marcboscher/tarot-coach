// Turns art-src/*.jpg (1898 Grimaud scans) into public/cards/<CardId>.webp + back.webp.
// Usage: npm run cards
import sharp from 'sharp';
import { mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'art-src');
const OUT = join(ROOT, 'public', 'cards');

const W = 480;
const H = 850; // all cards share this size (scans vary 0.544-0.581, so <4% stretch)
const RADIUS = Math.round(W * 0.04);
const QUALITY = 80;
const TRIM_THRESHOLD = 25;
const FALLBACK_MARGIN = 0.025; // fraction of each side cropped when trim() misbehaves

const SUITS = { S: 'Spades', H: 'Hearts', D: 'Diamonds', C: 'Clubs' };
const RANKS = { 1: 'Ace', 11: 'Jack', 12: 'Knight', 13: 'Queen', 14: 'King' };
const pad = (n) => String(n).padStart(2, '0');

function jobs() {
  const list = [];
  for (const [code, name] of Object.entries(SUITS)) {
    for (let r = 1; r <= 14; r++) list.push([`${code}${pad(r)}`, `${name}-${RANKS[r] ?? pad(r)}`]);
  }
  for (let r = 1; r <= 21; r++) list.push([`T${pad(r)}`, `Trumps-${pad(r)}`]);
  list.push(['EX', 'Trumps-Excuse'], ['back', 'Backside']);
  return list;
}

const mask = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" rx="${RADIUS}" ry="${RADIUS}" fill="#fff"/></svg>`,
);

async function trimmed(file) {
  const meta = await sharp(file).metadata();
  try {
    const { data, info } = await sharp(file).trim({ threshold: TRIM_THRESHOLD }).toBuffer({ resolveWithObject: true });
    const kept = (info.width * info.height) / (meta.width * meta.height);
    // Sane trim removes a few percent; anything wild means dark edges fooled it.
    if (kept > 0.85 && kept < 0.995) return { data, fallback: false };
  } catch {
    /* fall through */
  }
  const mx = Math.round(meta.width * FALLBACK_MARGIN);
  const my = Math.round(meta.height * FALLBACK_MARGIN);
  const data = await sharp(file)
    .extract({ left: mx, top: my, width: meta.width - 2 * mx, height: meta.height - 2 * my })
    .toBuffer();
  return { data, fallback: true };
}

async function build(id, srcName) {
  const file = join(SRC, `${srcName}.jpg`);
  if (!existsSync(file)) throw new Error(`missing source: ${file}`);
  const { data: trimmedData, fallback } = await trimmed(file);
  // Shave 0.6% off each side to drop scan-edge specks left by trim().
  const tm = await sharp(trimmedData).metadata();
  const ix = Math.round(tm.width * 0.006);
  const iy = Math.round(tm.height * 0.006);
  const data = await sharp(trimmedData)
    .extract({ left: ix, top: iy, width: tm.width - 2 * ix, height: tm.height - 2 * iy })
    .toBuffer();
  const out = await sharp(data)
    .resize(W, H, { fit: 'fill' })
    .normalise({ lower: 1, upper: 99 })
    .tint({ r: 255, g: 246, b: 228 }) // slight warm ivory cast, same for every card
    .ensureAlpha()
    .composite([{ input: mask, blend: 'dest-in' }])
    .webp({ quality: QUALITY, alphaQuality: 90 })
    .toFile(join(OUT, `${id}.webp`));
  return { id, bytes: out.size, fallback };
}

mkdirSync(OUT, { recursive: true });
let total = 0;
const fallbacks = [];
for (const [id, src] of jobs()) {
  const r = await build(id, src);
  total += r.bytes;
  if (r.fallback) fallbacks.push(id);
}
console.log(`${jobs().length} images, ${(total / 1024 / 1024).toFixed(2)} MB`);
if (fallbacks.length) console.log(`fixed-margin fallback used for: ${fallbacks.join(', ')}`);
