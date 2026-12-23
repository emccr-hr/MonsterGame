import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import { saveFolder } from './tools/saveFolder.ts';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

// Only on a computer that asks for it, in .env.local (see .env.example).
const savesTo = loadEnv('development', import.meta.dirname, 'SAVE_FOLDER').SAVE_FOLDER;

export default defineConfig({
  plugins: savesTo ? [saveFolder(resolve(import.meta.dirname, savesTo))] : [],
  // Relative paths so the build works from any static host or sub-folder (ADR 0006).
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2000, // Phaser alone is over the default 500 kB.
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
});
