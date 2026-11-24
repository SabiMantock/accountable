// Runs every check in turn: formatting, linting, types, secrets, then the tests.
// --quick leaves out the end-to-end tests. Exits 1 if any check failed.

import { keepAwake, runAll } from "./run-all.mjs";

const quick = process.argv.includes("--quick");

keepAwake();
runAll(
  [
    { name: "Frontend formatting (Prettier)", command: "prettier --check frontend" },
    // A warning fails too: some recommended rules are only warnings.
    { name: "Frontend linting (ESLint)", command: "eslint frontend --max-warnings 0" },
    { name: "Backend formatting (ruff format)", command: "uv run ruff format --check backend" },
    { name: "Backend linting (ruff check)", command: "uv run ruff check backend" },
    { name: "Frontend types (tsc)", command: "npm run typecheck -w frontend" },
    { name: "Backend types (ty)", command: "uv run ty check backend" },
    // Two scans: a git-ignored .env on disk is fine, one that's ever been committed isn't.
    { name: "Secrets in the git history (gitleaks)", command: "gitleaks git --redact --no-banner ." },
    { name: "Secrets in the files (gitleaks)", command: "gitleaks dir --redact --no-banner -c .gitleaks-dir.toml ." },
    {
      name: quick ? "Unit tests and coverage" : "All tests and coverage",
      command: quick ? "npm test -- --quick" : "npm test",
    },
  ],
  "checks",
);
