import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run a production build against the cobuy_test database.
 * Sign-in emails are written to tests/.outbox by the test-only file transport.
 * Set CHROME_PATH to use an installed Chrome when Playwright's browsers can't be downloaded.
 */
const PORT = 3100;
const launchOptions = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {};

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    launchOptions,
  },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"], browserName: "chromium", launchOptions } },
    { name: "tablet", use: { viewport: { width: 768, height: 1024 }, browserName: "chromium", launchOptions } },
    { name: "desktop", use: { viewport: { width: 1280, height: 800 }, browserName: "chromium", launchOptions } },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/sign-in`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      DATABASE_URL: "postgres://cobuy_app:cobuy_app_dev@localhost:5432/cobuy_test",
      APP_URL: `http://localhost:${PORT}`,
      RATE_LIMIT_SECRET: "e2e-only-secret-e2e-only-secret-000000",
      EMAIL_TRANSPORT: "file",
      EMAIL_OUTBOX_DIR: "tests/.outbox",
      CRON_SECRET: "e2e-only-cron-secret-e2e-only-cron-secret",
      FIELD_ENCRYPTION_KEY: "v1:ZTJlLW9ubHktZmllbGQta2V5LWUyZS1vbmx5LTAwMDA=",
      // The existing journeys sign in by email; guest.spec.ts uses /try, which works either way.
      FLAG_EMAIL_SIGN_IN: "true",
    },
  },
});
