// Downloads the 1898 Grimaud Tarot Nouveau scans (public domain, BnF Gallica via Wikimedia Commons)
// as 1000px-wide renditions into art-src/ (gitignored). Resumable. Run: node scripts/fetch-cards.mjs
import { mkdir, writeFile, access } from 'node:fs/promises';

const UA = 'tarot-coach-build/1.0 (offline card game; one-off asset fetch)';
const API = 'https://commons.wikimedia.org/w/api.php';
const PREFIX = 'Tarot nouveau - Grimaud - 1898 - ';
const OUT = new URL('../art-src/', import.meta.url);
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function getJson(params) {
  for (let attempt = 1; ; attempt++) {
    const r = await fetch(`${API}?${new URLSearchParams(params)}`, { headers: { 'User-Agent': UA } });
    const text = await r.text();
    try { return JSON.parse(text); } catch {
      if (attempt >= 6) throw new Error(`API error: ${text.slice(0, 80)}`);
      await sleep(30000 * attempt);
    }
  }
}

// Collect imageinfo for all 79 files, following API continuation (thumb URLs come in batches).
const info = new Map();
let cont = {};
do {
  const j = await getJson({
    action: 'query', generator: 'search', gsrsearch: `intitle:"${PREFIX.trim()}"`, gsrnamespace: '6',
    gsrlimit: '100', prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '1000',
    iiextmetadatafilter: 'LicenseShortName', format: 'json', ...cont,
  });
  for (const p of Object.values(j.query.pages)) {
    const ii = p.imageinfo?.[0];
    if (ii?.thumburl) info.set(p.title, ii);
    else if (!info.has(p.title)) info.set(p.title, null);
  }
  cont = j.continue ?? null;
  if (cont) await sleep(3000);
} while (cont);
if (info.size !== 79) throw new Error(`expected 79 files, got ${info.size}`);
const missing = [...info].filter(([, ii]) => !ii).map(([t]) => t);
if (missing.length) throw new Error(`no thumbnail info for: ${missing.join(', ')}`);

await mkdir(OUT, { recursive: true });
for (const [title, ii] of info) {
  const lic = ii.extmetadata?.LicenseShortName?.value;
  if (lic !== 'Public domain') throw new Error(`${title}: license ${lic}`);
  const name = title.replace('File:' + PREFIX, '').replace(/ /g, '');
  const dest = new URL(name, OUT);
  try { await access(dest); continue; } catch {}
  for (let attempt = 1; ; attempt++) {
    const r = await fetch(ii.thumburl, { headers: { 'User-Agent': UA } });
    if (r.ok) { await writeFile(dest, Buffer.from(await r.arrayBuffer())); break; }
    if (attempt >= 8) throw new Error(`${name}: HTTP ${r.status}`);
    await sleep(20000 * attempt);
  }
  console.log('ok', name);
  await sleep(2500);
}
console.log('done');
