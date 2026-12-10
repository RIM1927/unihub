import { defineConfig, devices } from '@playwright/test';

// E2E runs against a production build (`next start`) on a dedicated database that global-setup
// resets, migrates and seeds with synthetic data before every run.
const PORT = Number(process.env.E2E_PORT ?? 3100);
const E2E_DB = process.env.E2E_DATABASE_ADMIN_URL ?? 'postgres://postgres@127.0.0.1:5432/unihub_e2e';
const appUrl = E2E_DB.replace(/^postgres:\/\/[^@]+@/, `postgres://unihub_app:${process.env.APP_DB_PASSWORD ?? 'unihub_app_dev_pw'}@`);

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  globalSetup: './tests/e2e/global-setup.ts',
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: process.env.PW_CHANNEL ?? 'chrome',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'], channel: process.env.PW_CHANNEL ?? 'chrome', viewport: { width: 1440, height: 900 } } }],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DATABASE_URL: appUrl,
      APP_HASH_SECRET: process.env.APP_HASH_SECRET ?? 'e2e-secret-0123456789abcdef',
      NEXT_PUBLIC_SITE_URL: `http://localhost:${PORT}`,
      STORAGE_DIR: './.e2e-storage',
      FOUNDERS_PREVIEW: 'local-preview',
      RATE_LIMIT_DISABLED: '1',
      ALLOW_SYNTHETIC_COMMISSION: '1',
      CRON_SECRET: 'e2e-cron-secret',
    },
  },
});
