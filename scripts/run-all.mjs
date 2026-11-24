// Runs commands in turn. A failing one doesn't stop the later ones, so one run
// shows every failure. Exits 1 if any failed. Uses only Node's built-in modules.

import { spawn, spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** A Mac left idle can go to sleep mid-run, and the end-to-end tests then fail with
 *  timeouts (docs/STATUS.md, second review). macOS's caffeinate keeps it awake until
 *  this script ends. A closed lid still sleeps. */
export function keepAwake() {
  if (process.platform !== "darwin") return;
  const awake = spawn("caffeinate", ["-i", "-w", String(process.pid)], { stdio: "ignore" });
  awake.on("error", () => console.log("caffeinate didn't start, so the Mac may sleep during the run."));
  awake.unref();
}

/** `steps` are { name, command }. npm puts node_modules/.bin on the path. */
export function runAll(steps, noun) {
  const results = steps.map((step) => {
    console.log(`\n=== ${step.name}: ${step.command} ===\n`);
    const started = Date.now();
    const run = spawnSync(step.command, { cwd: root, stdio: "inherit", shell: true });
    const seconds = Math.round((Date.now() - started) / 1000);
    return { ...step, passed: !run.error && run.status === 0, seconds };
  });

  console.log("\n=== Summary ===");
  for (const r of results) {
    console.log(`${r.passed ? "PASS" : "FAIL"}  ${r.name}  (${r.seconds}s)`);
  }
  const failed = results.filter((r) => !r.passed);
  if (failed.length > 0) {
    console.log(`\n${failed.length} of ${results.length} ${noun} failed.`);
    process.exit(1);
  }
  console.log(`\nAll ${results.length} ${noun} passed.`);
}
