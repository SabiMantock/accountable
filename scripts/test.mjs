// Runs the test suites in turn: Vitest, pytest, then Playwright. --quick leaves out
// Playwright. Exits 1 if any suite failed.

import { keepAwake, runAll } from "./run-all.mjs";

const suites = [
  { name: "Frontend unit tests (Vitest)", command: "npm run test:unit" },
  { name: "Backend unit tests (pytest)", command: "npm run test:backend" },
  { name: "End-to-end tests (Playwright)", command: "npm run test:e2e" },
];

keepAwake();
runAll(process.argv.includes("--quick") ? suites.slice(0, 2) : suites, "suites");
