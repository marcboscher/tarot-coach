import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

/**
 * Version shown in « À propos ». Each publish to GitHub Pages gets the next number automatically:
 * major.minor come from package.json, the last number is the deploy workflow's run number (GITHUB_RUN_NUMBER),
 * followed by the short commit id. Local builds read e.g. "1.0-dev".
 */
const [major, minor] = version.split('.');
const run = process.env.GITHUB_RUN_NUMBER;
const sha = process.env.GITHUB_SHA?.slice(0, 7);
const appVersion = run ? `${major}.${minor}.${run}${sha ? ` (${sha})` : ''}` : `${major}.${minor}-dev`;

export default defineConfig({
  base: '/tarot-coach/',
  define: { __APP_VERSION__: JSON.stringify(appVersion) },
  plugins: [
    preact(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        globPatterns: ['**/*.{js,css,html,webp,woff2,woff,png,svg,ico}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: 'index.html',
      },
      manifest: {
        name: 'Tarot Coach',
        short_name: 'Tarot',
        lang: 'fr',
        description: 'Jouez au tarot et progressez avec un coach.',
        start_url: '/tarot-coach/',
        scope: '/tarot-coach/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#1a4a2c',
        theme_color: '#1a4a2c',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: {
    environment: 'node',
    // Local agent worktrees live under .claude/; never run their copies of the tests.
    exclude: ['**/node_modules/**', '**/dist/**', '.claude/**'],
  },
});
