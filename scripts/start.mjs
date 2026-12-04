// npm start: runs the built app on this computer the way Render runs it (DEPLOY-6). It
// reads the three settings from the repo's settings file, builds the frontend, then serves
// the app and the API at http://127.0.0.1:8080, signed in against Supabase and working on
// the team's data. It runs no migrations: the backend stops if the database isn't at the
// latest one.

import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const isWindows = process.platform === "win32";
const settingsFile = path.join(root, ".env");
const port = "8080";

if (!existsSync(settingsFile)) {
  console.error(
    [
      "",
      "npm start runs Accountable against the team's Supabase project. It needs a file called",
      ".env in the repo's top folder with these three lines:",
      "",
      "  DATABASE_URL=<the session pooler's connection string>",
      "  SUPABASE_URL=<the project's URL>",
      "  SUPABASE_PUBLISHABLE_KEY=<the project's publishable key>",
      "",
      "docs/specs/deployment.md says where to find each one. To run Accountable on this",
      "computer's own data instead, use npm run dev.",
      "",
    ].join("\n"),
  );
  process.exit(1);
}
process.loadEnvFile(settingsFile);
// The built app is never in local mode (decision 30), whatever the shell says.
delete process.env.ACCOUNTABLE_LOCAL;

const build = spawnSync("npm", ["run", "build"], { cwd: root, stdio: "inherit", shell: isWindows });
if (build.status !== 0) {
  console.error("\nThe frontend didn't build. The messages above say why.\n");
  process.exit(1);
}

console.log(`\nAccountable will be at http://127.0.0.1:${port} once the backend has checked its settings.\n`);
const backend = spawn("uv", ["run", "uvicorn", "backend.main:app", "--host", "127.0.0.1", "--port", port], {
  cwd: root,
  stdio: "inherit",
  shell: isWindows,
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => backend.kill(signal));
backend.on("exit", (code) => process.exit(code ?? 0));
