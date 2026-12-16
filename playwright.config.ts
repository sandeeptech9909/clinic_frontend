import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests for the clinic desk against a real API and database.
 * Each run seeds the demo clinic into a throwaway database (clinic_backend/src/infra/e2e-server.ts).
 *
 *   npm run test:e2e           starts a throwaway API (fresh demo clinic) and a desk on its own ports
 */
// Own ports and a throwaway database, so a run never touches the developer's API, desk, or data.
const API_PORT = Number(process.env.E2E_API_PORT || 3110);
const DESK_PORT = Number(process.env.E2E_DESK_PORT || 3102);
const API_URL = `http://localhost:${API_PORT}`;
const DESK_URL = `http://localhost:${DESK_PORT}`;
const LISTEN = `-H 127.0.0.1 -p ${DESK_PORT}`;
// E2E_PRODUCTION=1 tests the built desk, as clinics get it: some errors never show in `next dev`.
const PRODUCTION = process.env.E2E_PRODUCTION === "1";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL: DESK_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // System Chrome, so no browser download is needed.
    channel: "chrome",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel: "chrome" }, testIgnore: /every-page|loading-screens/ },
    // Opens every page for every login: long, so CI gives it a machine of its own, on the production build.
    { name: "pages", use: { ...devices["Desktop Chrome"], channel: "chrome" }, testMatch: /every-page|loading-screens/ },
    { name: "mobile", use: { ...devices["Pixel 7"], channel: "chrome" }, grep: /@mobile/ },
  ],
  webServer: [
    {
      command: "node src/infra/e2e-server.ts",
      cwd: "../clinic_backend",
      url: `${API_URL}/health`,
      env: { E2E_API_PORT: String(API_PORT), E2E_DESK_ORIGIN: DESK_URL },
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: PRODUCTION ? `npx next build && npx next start ${LISTEN}` : `npx next dev ${LISTEN}`,
      url: `${DESK_URL}/login`,
      env: { NEXT_DIST_DIR: PRODUCTION ? ".next-e2e-prod" : ".next-e2e", NEXT_PUBLIC_API_URL: API_URL },
      reuseExistingServer: false,
      timeout: 300_000,
    },
  ],
});
