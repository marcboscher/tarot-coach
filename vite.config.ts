import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';

export default defineConfig({
  base: '/tarot-coach/',
  plugins: [preact()],
  test: {
    environment: 'node',
  },
});
