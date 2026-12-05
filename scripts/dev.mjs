import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, watch } from "node:fs";
import { createRequire } from "node:module";
import { constants } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { devElectronPath } from "./dev-bundle.mjs";
import { start, stopChildren, stopGroup } from "./voice-app.mjs";

const repoDir = fileURLToPath(new URL("..", import.meta.url));
const desktopDir = join(repoDir, "apps/desktop");
const distDir = join(desktopDir, "dist-electron");
const bundles = ["main.cjs", "hub-preload.cjs", "pill-preload.cjs", "notepad-preload.cjs"];
const devServerUrl = "http://localhost:5783/";
const electronArgs = process.argv.slice(2).filter((arg) => arg !== "--");

const helperBuild = spawnSync("swift", ["build", "--package-path", "native/voice-helper"], {
  cwd: repoDir,
  stdio: "inherit",
});
if (helperBuild.status !== 0) process.exit(helperBuild.status ?? 1);

const electronPath = devElectronPath(
  createRequire(join(desktopDir, "package.json"))("electron"),
  join(desktopDir, ".dev"),
);
// macOS charges permission prompts to the app that launched the terminal, which may not be allowed
// the microphone at all. disclaim makes Electron answer for itself, as the packaged Voice.app does.
const disclaimPath = join(repoDir, "native/voice-helper/.build/debug/disclaim");
/** @type {import("node:child_process").ChildProcess | null} */
let electron = null;
let stopping = false;

function run(command, args, options = {}) {
  const child = start(command, args, { cwd: desktopDir, stdio: "inherit", ...options });
  child.on("error", (error) => {
    console.error(`dev: ${command} failed to start: ${error.message}`);
    stop(1);
  });
  return child;
}

function stop(code) {
  if (stopping) return;
  stopping = true;
  void stopChildren().then(() => process.exit(code));
}

function launchElectron() {
  /** @type {NodeJS.ProcessEnv} */
  const env = { ...process.env, VITE_DEV_SERVER_URL: devServerUrl };
  // Set when the dev loop itself runs under Electron (for example inside an Electron-based IDE).
  delete env.ELECTRON_RUN_AS_NODE;
  const child = run(disclaimPath, [electronPath, ".", ...electronArgs], { env });
  electron = child;
  child.on("exit", (code) => {
    if (electron === child) stop(code ?? 0);
  });
}

async function restartElectron() {
  const previous = electron;
  electron = null;
  if (previous) await stopGroup(previous);
  if (!stopping) launchElectron();
}

async function waitForDevServer() {
  for (;;) {
    try {
      if ((await fetch(new URL("hub.html", devServerUrl))).ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => stop(128 + constants.signals[signal]));
}

mkdirSync(distDir, { recursive: true });
for (const args of [["dev"], ["pack", "--watch"]]) {
  run("vp", args).on("exit", (code) => stop(code ?? 1));
}

const devServerReady = waitForDevServer();
/** @type {NodeJS.Timeout | undefined} */
let settleTimer;
let relaunch = Promise.resolve();
watch(distDir, () => {
  clearTimeout(settleTimer);
  settleTimer = setTimeout(() => {
    if (!bundles.every((file) => existsSync(join(distDir, file)))) return;
    relaunch = relaunch.then(() => devServerReady).then(restartElectron);
  }, 300);
});
