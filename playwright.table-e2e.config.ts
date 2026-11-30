import { defineConfig } from '@playwright/test';
import base from './playwright.config';

const port = Number(process.env.TABLE_E2E_PORT || 4191);
const outDir = 'dist-table-e2e';

// Full application and real seeded API. The spec creates and cleans up only
// its own records and restores preferences; it never purges account lanes.
export default defineConfig({
  ...base,
  testMatch: 'data-table-production.spec.ts',
  globalSetup: undefined,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  outputDir: 'test-results/table-e2e',
  use: {
    ...base.use,
    baseURL: `http://127.0.0.1:${port}`,
    viewport: { width: 1600, height: 1000 },
    trace: 'retain-on-failure',
  },
  // Override project viewports too: visible column-picker labels are useful
  // for interacting with the same controls a desktop user sees.
  projects: base.projects?.map((project) => ({
    ...project,
    use: { ...project.use, viewport: { width: 1600, height: 1000 } },
  })),
  webServer: {
    command: `npx vite build --mode testing --outDir ${outDir} && npx vite preview --outDir ${outDir} --host 127.0.0.1 --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}/login`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: { VITE_ROUTER: 'browser' },
  },
});
