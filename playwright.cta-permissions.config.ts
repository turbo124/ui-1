import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.PLAYWRIGHT_CTA_PERMISSIONS_PORT || 4177);
const baseURL = `http://127.0.0.1:${port}`;

// Real components and permission guards, with local API fixtures only.
export default defineConfig({
  testDir: './tests/browser',
  testMatch: 'cta-permissions*.spec.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 4,
  outputDir: 'test-results/cta-permissions',
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
  ],
  webServer: {
    command: `npx vite --config vite.cta-permissions.config.ts --host 127.0.0.1 --port ${port} --strictPort`,
    url: `${baseURL}/tests/browser/fixtures/cta-permissions/index.html`,
    reuseExistingServer: false,
    stdout: 'ignore',
    stderr: 'ignore',
    env: {
      VITE_IS_HOSTED: 'false',
      VITE_API_URL: baseURL,
    },
  },
});
