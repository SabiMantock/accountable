// Starts the backend for the end-to-end tests. Playwright starts its web
// servers before globalSetup runs, so the previous run's database is deleted
// here, before uvicorn opens it, rather than in a global setup file.
import { spawn } from "node:child_process";
import { rmSync } from "node:fs";

const db = process.env.ACCOUNTABLE_DB;
if (!db) {
  console.error("ACCOUNTABLE_DB must be set for the end-to-end backend.");
  process.exit(1);
}
for (const suffix of ["", "-wal", "-shm"]) rmSync(db + suffix, { force: true });

const port = process.env.ACCOUNTABLE_API_PORT ?? "8100";
const child = spawn(
  "uv",
  ["run", "uvicorn", "backend.main:app", "--host", "127.0.0.1", "--port", port, "--log-level", "warning"],
  { stdio: "inherit", shell: process.platform === "win32" },
);
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code) => process.exit(code ?? 0));
