// RUN-5: the seed and clear commands, run while the app is running, against the tests' own database.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { E2E_DB } from "../playwright.config";
import { expect, test } from "./fixtures";
import { createOrganization, get, type Row } from "./api";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function run(command: "seed" | "clear", answer: string) {
  const result = spawnSync("npm", ["run", command, "--silent"], {
    cwd: ROOT,
    input: answer,
    encoding: "utf8",
    env: { ...process.env, ACCOUNTABLE_DB: E2E_DB },
    shell: process.platform === "win32",
    timeout: 60_000,
  });
  expect(result.status, result.stderr).toBe(0);
  return result.stdout;
}

test.describe.configure({ timeout: 90_000 });

test("seed: any answer but yes changes nothing; yes replaces everything", async ({ page, request }) => {
  await createOrganization(request, { name: "Only Mine Ltd" });
  await page.goto("/organizations");
  await expect(page.getByRole("link", { name: "Only Mine Ltd" })).toBeVisible();

  const no = run("seed", "no\n");
  expect(no).toContain("replaces all of Accountable's data with fresh sample data");
  expect(no).toContain("Cancelled. Nothing was changed.");
  await page.reload();
  await expect(page.getByRole("link", { name: "Only Mine Ltd" })).toBeVisible();

  expect(run("seed", "yes\n")).toContain("The sample data is loaded");
  await page.reload();
  await expect(page.getByRole("link", { name: "Only Mine Ltd" })).toHaveCount(0);
  await expect(page.getByText("1–12 of 12")).toBeVisible();
});

test("clear: yes empties everything, and the browser shows it after a refresh", async ({ page, request }) => {
  await page.goto("/deals");
  await expect(page.getByText("1–25 of 40")).toBeVisible();

  expect(run("clear", "\n")).toContain("Cancelled. Nothing was changed.");
  expect((await get<Row[]>(request, "/deals")).length).toBe(40);

  expect(run("clear", "yes\n")).toContain("All the data is deleted");
  await page.reload();
  await expect(page.getByText("No deals yet.")).toBeVisible();
  await page.goto("/");
  await expect(page.getByText("No deals won yet", { exact: true })).toBeVisible();
});
