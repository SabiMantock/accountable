// Runs every test suite in turn: Vitest, pytest, then Playwright. A failing
// suite doesn't stop the later ones, so one run shows every failure. Exits 1
// if any suite failed. Uses only Node's built-in modules.

import { spawn, spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const isWindows = process.platform === "win32";

// A Mac left idle can go to sleep mid-run, and the end-to-end tests then fail with
// timeouts (docs/STATUS.md, second review). macOS's caffeinate keeps it awake until
// this script ends. A closed lid still sleeps.
if (process.platform === "darwin") {
  const awake = spawn("caffeinate", ["-i", "-w", String(process.pid)], { stdio: "ignore" });
  awake.on("error", () => console.log("caffeinate didn't start, so the Mac may sleep during the tests."));
  awake.unref();
}

const suites = [
  { name: "Frontend unit tests (Vitest)", script: "test:unit" },
  { name: "Backend unit tests (pytest)", script: "test:backend" },
  { name: "End-to-end tests (Playwright)", script: "test:e2e" },
];

const results = [];
for (const suite of suites) {
  console.log(`\n=== ${suite.name}: npm run ${suite.script} ===\n`);
  const started = Date.now();
  const run = spawnSync("npm", ["run", suite.script], { cwd: root, stdio: "inherit", shell: isWindows });
  const seconds = Math.round((Date.now() - started) / 1000);
  const passed = !run.error && run.status === 0;
  results.push({ ...suite, passed, seconds });
}

console.log("\n=== Summary ===");
for (const r of results) {
  console.log(`${r.passed ? "PASS" : "FAIL"}  ${r.name}  (${r.seconds}s)`);
}
const failed = results.filter((r) => !r.passed);
if (failed.length > 0) {
  console.log(`\n${failed.length} of ${results.length} suites failed.`);
  process.exit(1);
}
console.log(`\nAll ${results.length} suites passed.`);
