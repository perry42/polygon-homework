import { defineConfig, devices } from '@playwright/test';
import { POLL_INTERVAL_MS, WEB_ORIGIN, WEB_PORT } from './support/env';

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.e2e.ts',
  globalSetup: './global-setup.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  outputDir: './.results',
  use: {
    baseURL: WEB_ORIGIN,
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
    launchOptions: {
      args: ['--host-resolver-rules=MAP tile.openstreetmap.org 127.0.0.1'],
      ...(process.env.E2E_CHROMIUM_PATH ? { executablePath: process.env.E2E_CHROMIUM_PATH } : {}),
    },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
  webServer: {
    cwd: '..',
    command: `npx vite --port ${WEB_PORT} --strictPort`,
    url: WEB_ORIGIN,
    reuseExistingServer: false,
    timeout: 60_000,
    env: { VITE_POLL_INTERVAL_MS: String(POLL_INTERVAL_MS) },
  },
});
