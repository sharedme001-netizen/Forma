import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests',
  timeout: 60000,
  expect: { timeout: 10000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [
    ['list'],
    ['json', { outputFile: 'evidence/playwright-results.json' }],
    ['html', { outputFolder: 'evidence/report', open: 'never' }],
  ],
  use: {
    baseURL: process.env.FORMA_TEST_URL || 'http://127.0.0.1:5173',
    viewport: { width: 1440, height: 1000 },
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  outputDir: 'evidence/test-output',
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});
