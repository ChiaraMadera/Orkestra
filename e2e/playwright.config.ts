import { defineConfig, devices } from '@playwright/test';

const fakeOllamaPort = process.env['FAKE_OLLAMA_PORT'] ?? '11500';

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: process.env['E2E_BASE_URL'] ?? 'http://localhost:4200',
    trace: 'retain-on-failure',
    actionTimeout: 10_000,
    navigationTimeout: 15_000,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  // The docker compose stack is started outside Playwright (see README.md).
  webServer: {
    command: 'pnpm fake-ollama',
    url: `http://localhost:${fakeOllamaPort}/api/tags`,
    reuseExistingServer: true,
    timeout: 15_000,
  },
});
