import os from "node:os";
import path from "node:path";
import { defineConfig } from "@playwright/test";

// The tests' own database and ports, so they never touch data/accountable.db
// and run fine while `npm run dev` is running (RUN-6).
export const E2E_DB = path.join(os.tmpdir(), "accountable-e2e.db");
export const API_PORT = 8100;
export const WEB_PORT = 5273;
export const API_URL = `http://127.0.0.1:${API_PORT}`;
export const WEB_URL = `http://127.0.0.1:${WEB_PORT}`;

export default defineConfig({
  testDir: "./e2e",
  testMatch: "*.spec.ts",
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  reporter: [["list"]],
  use: {
    baseURL: WEB_URL,
    channel: "chrome",
    viewport: { width: 1440, height: 900 },
    // Off: twice, a full run failed inside Playwright while saving a per-test trace
    // (ENOENT on its own trace file), never in the app. Pass --trace on to record one.
    trace: "off",
  },
  projects: [{ name: "chrome", use: { channel: "chrome" } }],
  webServer: [
    {
      // Deletes the previous run's database, then starts uvicorn on it.
      command: "node e2e/serve-backend.mjs",
      url: `${API_URL}/api/health`,
      reuseExistingServer: false,
      timeout: 300_000,
      env: {
        // Local mode, so the tests sign in as the local user and never reach Supabase (RUN-6).
        ACCOUNTABLE_LOCAL: "1",
        ACCOUNTABLE_DB: E2E_DB,
        ACCOUNTABLE_TEST_MODE: "1",
        ACCOUNTABLE_API_PORT: String(API_PORT),
      },
      stdout: "ignore",
      stderr: "pipe",
    },
    {
      command: "node ../node_modules/vite/bin/vite.js",
      cwd: "frontend",
      url: WEB_URL,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        ACCOUNTABLE_WEB_PORT: String(WEB_PORT),
        ACCOUNTABLE_API_PORT: String(API_PORT),
      },
      stdout: "ignore",
      stderr: "pipe",
    },
  ],
});
