// Starts Accountable: the backend and the frontend together, then opens the
// dashboard in the browser. Uses only Node's built-in modules, so it works
// before `npm install` has run. Ctrl+C stops both servers.
//
// ACCOUNTABLE_API_PORT and ACCOUNTABLE_WEB_PORT override the ports (8000 and
// 5173). BROWSER, if already set (for example to "none"), is left alone.

import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const isWindows = process.platform === "win32";
const apiPort = Number(process.env.ACCOUNTABLE_API_PORT ?? 8000);
const webPort = Number(process.env.ACCOUNTABLE_WEB_PORT ?? 5173);

function fail(...lines) {
  console.error(["", ...lines, ""].join("\n"));
  process.exit(1);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// 1. Node.js 24 or later, and uv.
const nodeMajor = Number(process.versions.node.split(".")[0]);
if (nodeMajor < 24) {
  fail(
    `Accountable needs Node.js 24 or later. This computer has ${process.version}.`,
    "Install the current LTS from https://nodejs.org, then run npm run dev again.",
  );
}
const uvCheck = spawnSync("uv", ["--version"], { stdio: "ignore", shell: isWindows });
if (uvCheck.error || uvCheck.status !== 0) {
  fail(
    "Accountable needs uv, which runs its Python backend, and it wasn't found.",
    "Install it from https://docs.astral.sh/uv/getting-started/installation/,",
    "open a new terminal, then run npm run dev again.",
  );
}

// 2. The npm packages, the first time.
if (!existsSync(path.join(root, "node_modules"))) {
  console.log("Installing the frontend packages. This takes a minute the first time.");
  const install = spawnSync("npm", ["install"], { cwd: root, stdio: "inherit", shell: isWindows });
  if (install.status !== 0) fail("npm install didn't finish. The messages above say why.");
}

// 3. Both ports must be free.
function portIsFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once("error", () => resolve(false));
    server.once("listening", () => server.close(() => resolve(true)));
    server.listen(port, "127.0.0.1");
  });
}
for (const [port, what] of [
  [apiPort, "the backend"],
  [webPort, "the frontend"],
]) {
  if (!(await portIsFree(port))) {
    fail(
      `Port ${port}, which ${what} uses, is already in use.`,
      "Accountable may already be running in another terminal. Stop it with Ctrl+C there,",
      "or close whatever else is using the port, then run npm run dev again.",
    );
  }
}

// 4. Start a server, and stop everything if it stops by itself.
const children = [];
let stopping = false;

function start(name, command, args, options = {}) {
  const child = spawn(command, args, {
    // No stdin: the servers don't need it, and Ctrl+C is handled here.
    stdio: ["ignore", "inherit", "inherit"],
    shell: isWindows && options.shell !== false,
    // Its own process group on Mac and Linux, so stopping it stops its children too.
    detached: !isWindows,
    env: { ...process.env, ...options.env },
    cwd: options.cwd ?? root,
  });
  child.name = name;
  children.push(child);
  child.on("exit", () => {
    // On Windows, Ctrl+C reaches the servers before it reaches this script.
    setTimeout(() => {
      if (!stopping) {
        console.error(`\nThe ${name} stopped unexpectedly. Stopping Accountable.`);
        stop(1);
      }
    }, 500);
  });
  return child;
}

function isRunning(child) {
  return child.exitCode === null && child.signalCode === null;
}

function killTree(child) {
  if (!isRunning(child)) return;
  if (isWindows) {
    spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      // Already gone.
    }
  }
}

async function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  console.log("\nStopping Accountable.");
  for (const child of children) killTree(child);
  const deadline = Date.now() + 8000;
  while (children.some(isRunning) && Date.now() < deadline) await sleep(100);
  for (const child of children) {
    if (isRunning(child) && !isWindows) {
      try {
        process.kill(-child.pid, "SIGKILL");
      } catch {
        // Already gone.
      }
    }
  }
  process.exit(code);
}

process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
process.on("SIGHUP", () => stop(0));

// 5. The backend, then wait until it answers.
const firstRun = !existsSync(path.join(root, ".venv"));
if (firstRun) {
  console.log("Installing Python and the backend's packages. The first run needs the internet");
  console.log("and can take a few minutes.");
}
// Local mode: the SQLite file and the local user, whatever the shell's settings say (RUN-7).
start("backend", "uv", ["run", "uvicorn", "backend.main:app", "--host", "127.0.0.1", "--port", String(apiPort)], {
  env: { ACCOUNTABLE_LOCAL: "1" },
});

async function backendIsReady() {
  try {
    const response = await fetch(`http://127.0.0.1:${apiPort}/api/health`);
    return response.ok;
  } catch {
    return false;
  }
}

const timeoutMs = firstRun ? 15 * 60_000 : 120_000;
const startedAt = Date.now();
let lastNote = startedAt;
while (!(await backendIsReady())) {
  if (stopping) await new Promise(() => {});
  if (Date.now() - startedAt > timeoutMs) {
    console.error("\nThe backend didn't start in time. The messages above say why.");
    await stop(1);
  }
  if (Date.now() - lastNote > 15_000) {
    console.log("Still waiting for the backend to start...");
    lastNote = Date.now();
  }
  await sleep(300);
}

// 6. The frontend, which opens the browser once it's ready.
function chromeName() {
  if (process.platform === "darwin") {
    const places = ["/Applications/Google Chrome.app", path.join(os.homedir(), "Applications/Google Chrome.app")];
    return places.some((p) => existsSync(p)) ? "google chrome" : null;
  }
  if (isWindows) {
    const bases = [process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA];
    const found = bases.filter(Boolean).some((base) => existsSync(path.join(base, "Google/Chrome/Application/chrome.exe")));
    return found ? "chrome" : null;
  }
  for (const name of ["google-chrome", "google-chrome-stable"]) {
    if (spawnSync("which", [name], { stdio: "ignore" }).status === 0) return name;
  }
  return null;
}

const viteEnv = {
  ACCOUNTABLE_API_PORT: String(apiPort),
  ACCOUNTABLE_WEB_PORT: String(webPort),
};
if (process.env.BROWSER === undefined) {
  const chrome = chromeName();
  if (chrome) viteEnv.BROWSER = chrome;
}

start("frontend", process.execPath, [path.join(root, "node_modules/vite/bin/vite.js"), "--open"], {
  cwd: path.join(root, "frontend"),
  env: viteEnv,
  shell: false,
});

console.log(`\nAccountable is running at http://127.0.0.1:${webPort}. Press Ctrl+C to stop it.\n`);
