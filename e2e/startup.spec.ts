// Criterion 1: one command starts Accountable, and a restart keeps every change.
import { spawn, type ChildProcess } from "node:child_process";
import { rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "./fixtures";

const API_PORT = 8200;
const WEB_PORT = 5373;
const WEB = `http://127.0.0.1:${WEB_PORT}`;
const DB = path.join(os.tmpdir(), "accountable-startup-test.db");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function answers(url: string): Promise<boolean> {
  try {
    return (await fetch(url)).ok;
  } catch {
    return false;
  }
}

async function waitFor(check: () => Promise<boolean>, ms: number) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("timed out");
}

function startApp(): ChildProcess {
  return spawn(process.execPath, ["scripts/dev.mjs"], {
    cwd: ROOT,
    env: { ...process.env, ACCOUNTABLE_API_PORT: String(API_PORT), ACCOUNTABLE_WEB_PORT: String(WEB_PORT), ACCOUNTABLE_DB: DB, BROWSER: "none" },
    stdio: "ignore",
  });
}

async function stopApp(app: ChildProcess) {
  const exited = new Promise((resolve) => app.once("exit", resolve));
  app.kill("SIGINT"); // what Ctrl+C sends
  await exited;
}

test.describe.configure({ timeout: 180_000 });

test("npm run dev starts both servers on the dashboard, Ctrl+C stops both, and a restart keeps the data", async ({ page }) => {
  for (const suffix of ["", "-wal", "-shm"]) rmSync(DB + suffix, { force: true });
  let app = startApp();
  try {
    await waitFor(() => answers(`${WEB}/api/health`), 120_000);
    await page.goto(WEB);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Good (morning|afternoon|evening)$/);
    await expect(page.getByText("21 open deals, 4 late")).toBeVisible(); // a new database gets the sample data

    await page.goto(`${WEB}/organizations`);
    await page.getByRole("button", { name: "New organization" }).click();
    await page.getByRole("dialog").getByLabel("Name").fill("Survives Restarts Ltd");
    await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();

    // Leave the app first. Vite's client in an open page polls the server while it's down
    // and reloads the page once it's back, which can cut across the goto after the restart.
    await page.goto("about:blank");
    await stopApp(app);
    expect(await answers(`http://127.0.0.1:${API_PORT}/api/health`)).toBe(false);
    expect(await answers(WEB)).toBe(false);

    app = startApp();
    await waitFor(() => answers(`${WEB}/api/health`), 60_000);
    await page.goto(`${WEB}/organizations`);
    await expect(page.getByRole("table").getByRole("link", { name: "Survives Restarts Ltd" })).toBeVisible();
    await expect(page.getByText("1–13 of 13")).toBeVisible(); // not reseeded
  } finally {
    if (app.exitCode === null) await stopApp(app);
  }
});
