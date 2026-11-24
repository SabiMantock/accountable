// Vite, Vitest and Playwright strip types without checking them, so without this
// nothing in npm test would catch a type error, or an unused import, variable or
// parameter (noUnusedLocals and noUnusedParameters in each tsconfig.json). It sits
// here because Vitest runs first; it checks the end-to-end tests' code too.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

// The frontend's own copy: the one at the repo root is TypeScript 6, for ESLint.
const tsc = fileURLToPath(new URL("../node_modules/typescript/bin/tsc", import.meta.url));

it.each([
  ["the frontend", "../"],
  ["the end-to-end tests", "../../e2e/"],
])(
  "%s type-check",
  (_name, project) => {
    const run = spawnSync(process.execPath, [tsc, "--noEmit", "-p", fileURLToPath(new URL(project, import.meta.url))], {
      encoding: "utf8",
    });
    expect(run.stdout + run.stderr).toBe("");
    expect(run.status).toBe(0);
  },
  60_000,
);
