import { defineConfig } from "@playwright/test";

const PORT = 3200;

/** End-to-end tests drive the installed Chrome against a dev server on an in-memory database. */
export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: "chrome",
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
  },
  webServer: {
    command: `npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}/api/v1/health`,
    timeout: 180_000,
    reuseExistingServer: true,
    env: {
      PGLITE_DIR: "memory",
      PUBLIC_BASE_URL: `http://localhost:${PORT}`,
      DATABASE_URL: "",
      ADMIN_USERNAME: "e2e-admin",
      ADMIN_INITIAL_PASSWORD: "e2e-initial-password",
      ALLOW_DEMO_RESET: "1",
    },
  },
});
