import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: './tests/browser',
  testMatch: 'recurring-wizard.spec.ts',
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:4176', trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npx vite --host 127.0.0.1 --port 4176 --strictPort',
    url: 'http://127.0.0.1:4176/tests/browser/fixtures/recurring-wizard/index.html',
    reuseExistingServer: false,
  },
});
