import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: { target: 'es2023', modulePreload: { polyfill: false } },
  test: { include: ['tests/*.test.ts'] },
} as Parameters<typeof defineConfig>[0]);
