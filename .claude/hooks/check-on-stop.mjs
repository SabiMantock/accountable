// Claude Code's Stop hook: runs npm run check:quick when Claude finishes a turn, and
// sends a failure back for Claude to fix. Exit code 2 blocks the stop, and Claude reads
// what's on stderr. It blocks once: stop_hook_active says Claude is already carrying on
// because of a stop hook, and then the stop goes through.

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { stripVTControlCharacters } from "node:util";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const LINES_PER_CHECK = 60;

const input = JSON.parse(readFileSync(0, "utf8"));
if (input.stop_hook_active) process.exit(0);

// 2>&1 keeps each error under its own check: Prettier and Vitest report theirs on stderr.
const run = spawnSync("npm run check:quick 2>&1", { cwd: root, shell: true, encoding: "utf8", maxBuffer: 1e8 });
if (run.status === 0) process.exit(0);

// Only the failed checks' own output, so it isn't lost among the ones that passed.
const output = stripVTControlCharacters(run.stdout);
const failed = [...output.matchAll(/^FAIL {2}(.+?) {2}\(/gm)].map((match) => match[1]);
const sections = output
  .split(/^(?==== )/m)
  .filter((section) => failed.some((name) => section.startsWith(`=== ${name}: `)))
  .map((section) => section.trim().split("\n").slice(-LINES_PER_CHECK).join("\n"));

console.error(
  [
    `npm run check:quick failed in ${root}: ${[...new Set(failed)].join(", ") || "it didn't finish"}.`,
    "Fix what it found, without weakening a rule, then run it again.",
    ...(sections.length > 0 ? sections : [output.slice(-4000)]),
  ].join("\n\n"),
);
process.exit(2);
