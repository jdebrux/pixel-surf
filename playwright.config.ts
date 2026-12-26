import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  timeout: 45_000,
  use: {
    baseURL: 'http://127.0.0.1:4390',
    channel: 'chromium',
    viewport: { width: 1280, height: 720 },
    launchOptions: { args: process.platform === 'darwin' ? ['--use-angle=metal', '--ignore-gpu-blocklist'] : [] },
  },
  webServer: {
    command: 'npx vite preview --port 4390 --strictPort --host 127.0.0.1',
    url: 'http://127.0.0.1:4390',
    reuseExistingServer: false,
  },
});
