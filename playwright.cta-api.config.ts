import { defineConfig } from '@playwright/test';
import { config } from 'dotenv';

config({ path: '.env.testing', override: true });

export default defineConfig({
  testDir: './tests/api',
  testMatch: 'cta-permissions.spec.ts',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 30000,
  use: { baseURL: process.env.VITE_API_URL },
  outputDir: 'test-results/cta-api',
});
