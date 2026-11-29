import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.TABLE_PERFORMANCE_PORT || 4176);
export default defineConfig({
  testDir: './tests/browser',
  testMatch: 'data-table*.spec.ts',
  workers: 1,
  retries: 0,
  use: { baseURL: `http://127.0.0.1:${port}`, trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: devices['Desktop Chrome'] },
    { name: 'firefox', use: devices['Desktop Firefox'] },
  ],
  webServer: {
    command: `npx vite build --config vite.table-performance.config.ts && npx vite preview --config vite.table-performance.config.ts --host 127.0.0.1 --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}/tests/browser/fixtures/data-table/index.html`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
