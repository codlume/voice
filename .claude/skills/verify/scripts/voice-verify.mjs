#!/usr/bin/env node
import { execFile, execFileSync, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  appendFileSync,
  copyFileSync,
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

import {
  CONTENDING_VOICE_MESSAGE,
  runningVoiceProcesses,
} from "../../../../native/voice-helper/scripts/helper.mjs";
import { fixturesDir } from "../../../../scripts/fixtures.mjs";
import {
  clipboardKept,
  electronTarget,
  restoreClipboard,
  saveClipboard,
  textEditTarget,
} from "../../../../scripts/targets.mjs";
import { clickExpression, visible } from "./click-expression.mjs";
import { parseDictateFlags } from "./dictate-flags.mjs";
import { keyEvents } from "./key-events.mjs";
import { keyedMeeting } from "./meeting-audio.mjs";
import { scoreMeeting, scoreSpeakers, scoreSummary, speakerLine } from "./meeting-score.mjs";
import {
  expectedLanding,
  freshLast,
  optionShortcutTransform,
  parseTransformFlags,
  pillSummary,
  resolveOutcome,
  shouldEscape,
  TRANSFORM_PARAGRAPH,
  transformLogLine,
} from "./transforms.mjs";
import {
  dictations,
  scenarioNamed,
  scenarioPrerequisites,
  scenarioSettings,
  unreadyModels,
} from "./scenarios.mjs";
import {
  claimScratch,
  electronDependency,
  electronPath,
  evaluateInMain,
  holdKey,
  landedText,
  modelFiles,
  optionalModelFiles,
  Page,
  prepareUserData,
  processIdentity,
  releaseUserData,
  repoDir,
  sameProcess,
  scratchPath,
  signalGroup,
  smokeEnvironment,
  snapshotStream,
  start,
  stopChildren,
  launchVoice,
  worktreeIdentity,
} from "../../../../scripts/voice-app.mjs";

const desktopDir = join(repoDir, "apps/desktop");
const helperDir = join(repoDir, "native/voice-helper");
const worktree = realpathSync(repoDir);
const worktreeId = worktreeIdentity(worktree);
const userDataPath = scratchPath("voice-verify", worktree);
const statePath = `${userDataPath}.json`;
const savedClipboardPath = `${userDataPath}.clipboard.json`;
const evidenceRoot = join(tmpdir(), "voice-verify-evidence", worktreeId);

const [command = "help", ...args] = process.argv.slice(2);
const show = (value) => JSON.stringify(value);
const out = (value) =>
  console.log(typeof value === "string" ? value : JSON.stringify(value, null, 2));
const fail = (message) => {
  throw new Error(message);
};

const scenarioOwner = args.find((arg) => arg.startsWith("--scenario-owner="))?.split("=")[1];

class VerificationBlocked extends Error {
  constructor(message, prerequisites) {
    super(message);
    this.prerequisites = prerequisites;
  }
}

function runVerifier(argv, { signal, timeout = 180_000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = execFile(
      process.execPath,
      [fileURLToPath(import.meta.url), ...argv],
      { timeout, detached: true, maxBuffer: 4 * 1024 * 1024 },
      (error, stdout, stderr) => {
        try {
          const result = JSON.parse(stdout);
          if (error && result.status === "BLOCKED")
            return reject(new VerificationBlocked(result.error, result.prerequisites));
          if (!error) return resolve(result);
        } catch (parseError) {
          if (!error) return reject(parseError);
        }
        reject(new Error(`${argv[0]} failed: ${stderr || error.message}`));
      },
    );
    const interrupt = () => child.kill("SIGTERM");
    signal?.addEventListener("abort", interrupt, { once: true });
    child.once("close", () => signal?.removeEventListener("abort", interrupt));
    if (signal?.aborted) interrupt();
  });
}

function readState() {
  try {
    return JSON.parse(readFileSync(statePath, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function publishState(state, claim = false) {
  const temporary = `${statePath}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporary, JSON.stringify(state, null, 2), { flag: "wx" });
    if (claim) linkSync(temporary, statePath);
    else renameSync(temporary, statePath);
  } finally {
    rmSync(temporary, { force: true });
  }
}

// An instance another run now owns blocks a scenario; one this run owns that is gone fails it.
function requireInstance(owner = scenarioOwner) {
  const state = readState();
  if (owner && state?.scenarioOwner !== owner)
    throw new VerificationBlocked("scenario lost ownership of its instance", {
      instance: [state ?? "none"],
    });
  if (!state?.port || !sameProcess(state.electronPid, state.electronIdentity)) {
    fail(
      owner
        ? `the scenario's Voice instance exited; see ${state.logPath}`
        : "no ready verify instance; start one with `voice-verify.mjs launch` and wait for ready",
    );
  }
  return state;
}

// The meeting notepad exists only while it is open.
const PAGES = new Set(["hub", "pill", "notepad"]);

async function connect(which) {
  const state = requireInstance();
  return Page.connect(state.port, `${which}.html`, { timeoutMs: 5000 });
}

function evidenceDir() {
  const dir = join(evidenceRoot, requireInstance().runId);
  mkdirSync(dir, { recursive: true });
  return dir;
}

function otherVoiceProcesses(ownUserData) {
  return runningVoiceProcesses().filter((line) => !ownUserData || !line.includes(ownUserData));
}

async function waitOn(page, expression, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  let last;
  while (Date.now() < deadline) {
    // A matched element is truthy but cannot be returned by value.
    last = await page.evaluate(
      `Promise.resolve(${expression}).then((v) => (v instanceof Node ? true : v), () => false)`,
    );
    if (last) return last;
    await sleep(100);
  }
  throw new Error(`timed out after ${timeoutMs} ms waiting for ${expression} (last ${show(last)})`);
}

// Resolves once no finite animation or transition runs, two frames later, so a shot never catches
// a dialog or page halfway in.
// Base UI starts enter transitions a frame after mount, so it takes two quiet frames in a row.
// A covered window may stop sending frames, so each wait also ends on a timer.
const SETTLE = `new Promise(async (resolve) => {
  const frame = () => new Promise((r) => { requestAnimationFrame(() => r()); setTimeout(r, 100); });
  const deadline = performance.now() + 3000;
  let quiet = 0;
  while (quiet < 2 && performance.now() < deadline) {
    await frame();
    const busy = document.getAnimations().filter((a) => a.playState === "running" && Number.isFinite(a.effect?.getComputedTiming().endTime));
    if (busy.length === 0) quiet += 1;
    else {
      quiet = 0;
      await Promise.race([Promise.all(busy.map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 500))]);
    }
  }
  resolve(true);
})`;
const OPEN_POPUP =
  'Boolean(document.querySelector(\'[role="dialog"], [role="alertdialog"], [role="listbox"], [role="menu"], [data-app-modal][data-open]\'))';

// Meeting fixtures play this many times faster than real time.
const MEETING_FIXTURE_SPEED = 8;
const MEETING_FIXTURE_BYTES_PER_MS = (16_000 * 2) / 1000;

function calendarGuest(name, email, { declined = false, room = false } = {}) {
  return { name, email, isCurrentUser: false, declined, isRoomOrResource: room };
}

function calendarFixture(now) {
  const minute = 60_000;
  const me = {
    name: "Una Example",
    email: "una@example.com",
    isCurrentUser: true,
    declined: false,
    isRoomOrResource: false,
  };
  return {
    events: [
      {
        startedAt: now - 2 * minute,
        endedAt: now + 28 * minute,
        allDay: false,
        cancelled: false,
        attendees: [
          me,
          calendarGuest("Ada Example", "ada@example.com"),
          calendarGuest("Grace Example", "grace@example.com"),
          calendarGuest("Room Example 4", "room4@example.com", { room: true }),
          calendarGuest("Lin Example", "lin@example.com", { declined: true }),
        ],
      },
      // The next two cover the whole recording and start nearer to it than the meeting's own
      // event, so each would win if its filter were missing.
      {
        startedAt: now - minute,
        endedAt: now + 29 * minute,
        allDay: false,
        cancelled: true,
        attendees: [me, calendarGuest("Trent Example", "trent@example.com")],
      },
      {
        startedAt: now - minute / 2,
        endedAt: now + 30 * minute,
        allDay: false,
        cancelled: false,
        attendees: [
          me,
          calendarGuest("Niaj Example", "niaj@example.com", { declined: true }),
          calendarGuest("Room Example 7", "room7@example.com", { room: true }),
        ],
      },
      {
        startedAt: now - 30 * minute,
        endedAt: now + 1000,
        allDay: false,
        cancelled: false,
        attendees: [me, calendarGuest("Mallory Example", "mallory@example.com")],
      },
      {
        startedAt: now - 30 * minute,
        endedAt: now + 30 * minute,
        allDay: false,
        cancelled: false,
        attendees: [me],
      },
      {
        startedAt: now - 12 * 60 * minute,
        endedAt: now + 12 * 60 * minute,
        allDay: true,
        cancelled: false,
        attendees: [
          calendarGuest("Oscar Example", "oscar@example.com"),
          calendarGuest("Peggy Example", "peggy@example.com"),
        ],
      },
    ],
  };
}

async function pollAsync(check, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const result = await check();
    if (result !== undefined) return result;
    await sleep(100);
  }
  throw new Error(`timed out after ${timeoutMs} ms waiting for ${label}`);
}

async function poll(check, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const result = check();
    if (result !== undefined) return result;
    await sleep(50);
  }
  throw new Error(`timed out after ${timeoutMs} ms waiting for ${label}`);
}

const newest = (dir) => {
  let latest = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true, recursive: true })) {
    if (!entry.isFile() || entry.parentPath.includes("node_modules")) continue;
    latest = Math.max(latest, statSync(join(entry.parentPath, entry.name)).mtimeMs);
  }
  return latest;
};
const mtime = (path) => (existsSync(path) ? statSync(path).mtimeMs : 0);

// A second copy of Voice on the instance's userData, as when the user opens Voice again.
function openSecondCopy(state, ...extraArgs) {
  const env = smokeEnvironment(state.userData, {
    VOICE_HELPER_TEST_AUDIO: state.fakeMicrophonePath,
  });
  return spawnSync(electronPath(), [".", ...extraArgs], { cwd: desktopDir, env, timeout: 30_000 });
}

const fnpostBinary = join(helperDir, ".build/debug/fnpost");

const readKeyState = (key) =>
  execFileSync(fnpostBinary, [key, "state"], { encoding: "utf8" }).trim();

function exclusiveDesktop(state, { recheckInstance = false } = {}) {
  const check = () => {
    if (recheckInstance) requireInstance();
    const others = otherVoiceProcesses(state.userData);
    if (others.length > 0)
      throw new VerificationBlocked(CONTENDING_VOICE_MESSAGE, { desktop: others });
  };
  const fnpost = (...keys) => {
    check();
    execFileSync(fnpostBinary, keys, { stdio: "ignore" });
  };
  return { check, fnpost, keyState: readKeyState };
}

function interruptible(message) {
  let interrupt;
  const interrupted = new Promise((_, reject) => {
    interrupt = () => reject(new Error(message));
  });
  process.on("SIGINT", interrupt);
  process.on("SIGTERM", interrupt);
  process.on("SIGHUP", interrupt);
  return {
    wait: (promise) => Promise.race([promise, interrupted]),
    release() {
      process.removeListener("SIGINT", interrupt);
      process.removeListener("SIGTERM", interrupt);
      process.removeListener("SIGHUP", interrupt);
    },
  };
}

async function armTransform({ hub, snapshots, target, wait }) {
  await wait(target.open(TRANSFORM_PARAGRAPH));
  await wait(target.selectAll());
  const before = await wait(target.read());
  await wait(target.front());
  await wait(
    waitOn(hub, "!document.hasFocus()", 3000).catch(() =>
      fail("the Voice window kept focus, so no shortcut is registered"),
    ),
  );
  await wait(
    snapshots.waitFor((s) => s.session.kind === "idle", {
      timeoutMs: 5000,
      label: "an idle Flow Bar before the shortcut",
    }),
  );
  return before;
}

async function pressTransform({ desktop, snapshots, keycode, escape, wait }) {
  const pressedAt = Date.now();
  desktop.fnpost("combo", String(keycode), "option", "--side=left");
  const started = await wait(
    snapshots.waitFor((s) => ["transforming", "transformDone"].includes(s.session.kind), {
      timeoutMs: 5000,
      label: "a transform run after the shortcut (Transforms on, target frontmost)",
    }),
  );
  const runFrom = snapshots.items.indexOf(started);
  let escapedAfterMs = null;
  if (shouldEscape(escape, started.session.kind)) {
    await wait(sleep(400));
    if (shouldEscape(escape, snapshots.items.at(-1).session.kind)) {
      desktop.fnpost("escape");
      escapedAfterMs = Date.now() - pressedAt;
    }
  }
  return { pressedAt, started, runFrom, escapedAfterMs };
}

async function followTransform({ snapshots, state, logOffset, pressed, wait }) {
  const { started, runFrom, pressedAt } = pressed;
  const finished =
    started.session.kind === "transformDone"
      ? started
      : await wait(
          snapshots.waitFor((s) => ["transformDone", "idle"].includes(s.session.kind), {
            timeoutMs: 150_000,
            label: "the transform to finish",
          }),
        );
  const finishedMs = Date.now() - pressedAt;
  const run = snapshots.items.slice(runFrom);
  const newLog = () => readFileSync(state.logPath).subarray(logOffset).toString("utf8");
  const logged = await wait(
    poll(() => transformLogLine(newLog()) ?? undefined, 5000, "transform line").catch(() => null),
  );
  return { finished, finishedMs, run, logged };
}

async function collectTransform({ hub, target, outcome, pressedAt, clipboardSaved, wait }) {
  const last = await wait(hub.evaluate("window.voice.getLastTransform()").catch(() => null));
  const lastTransform = freshLast(last, pressedAt);
  const expected = expectedLanding(outcome, lastTransform);
  const { text: after, landedMs } =
    expected === null
      ? { text: await wait(target.read()), landedMs: null }
      : await wait(landedText(() => target.read(), expected, { timeoutMs: 2000 }));
  const clipboardUnchanged = await wait(clipboardKept(clipboardSaved));
  return { lastTransform, after, landedMs, clipboardUnchanged };
}

const commands = {
  async doctor({ print = true } = {}) {
    const state = readState();
    const instance = state && sameProcess(state.electronPid, state.electronIdentity) ? state : null;
    let cdp = null;
    if (instance) {
      try {
        const targets = await (await fetch(`http://127.0.0.1:${instance.port}/json`)).json();
        cdp = targets.filter((t) => t.type === "page").map((t) => t.url.split("/").at(-1));
      } catch (error) {
        cdp = `unreachable: ${error.message}`;
      }
    }
    const appBuilt = mtime(join(desktopDir, "dist-electron/main.cjs"));
    const appSource = Math.max(
      newest(join(desktopDir, "src")),
      newest(join(repoDir, "packages/cleanup/src")),
    );
    const helperBuilt = mtime(join(helperDir, ".build/debug/voice-helper"));
    const helperSource = newest(join(helperDir, "Sources"));
    const cache =
      process.env.VOICE_TEST_MODELS_DIR ??
      join(homedir(), "Library/Caches/Voice Development/test-models");
    const report = {
      node: process.version,
      dependencies: {
        workspace: existsSync(join(repoDir, "node_modules"))
          ? "installed"
          : "missing: run pnpm install",
        electron: electronDependency().status,
      },
      app: !appBuilt
        ? "not built: run pnpm build"
        : appBuilt < appSource
          ? "stale: run pnpm build"
          : "built",
      helper: !helperBuilt
        ? "not built: run swift build --package-path native/voice-helper"
        : helperBuilt < helperSource
          ? "stale: run swift build --package-path native/voice-helper"
          : "built",
      fnpost: existsSync(join(helperDir, ".build/debug/fnpost")) ? "built" : "missing",
      fixtures: Object.values(dictations).every(({ fixture }) =>
        existsSync(join(fixturesDir, fixture)),
      )
        ? "present"
        : "missing: run node scripts/fixtures.mjs",
      testModels: Object.fromEntries(
        Object.entries(modelFiles).map(([id, file]) => [
          id,
          existsSync(join(cache, file)) ? "cached" : "will download",
        ]),
      ),
      optionalTestModels: Object.fromEntries(
        Object.entries(optionalModelFiles).map(([id, file]) => [
          id,
          existsSync(join(cache, file)) ? "cached" : "missing",
        ]),
      ),
      instance: instance
        ? { ...instance, cdpPages: cdp }
        : state
          ? sameProcess(state.ownerPid, state.ownerIdentity)
            ? `launching: ${show(state)}`
            : "stale instance record; run voice-verify.mjs stop"
          : "none",
      otherVoiceProcesses: otherVoiceProcesses(instance?.userData),
    };
    if (instance && Array.isArray(cdp)) {
      const hub = await connect("hub");
      const s = await hub.evaluate("window.voice.getSnapshot()");
      hub.close();
      report.snapshot = { session: s.session, permissions: s.permissions, models: s.models };
    }
    if (print) out(report);
    return report;
  },

  async launch() {
    electronPath();
    const existing = readState();
    if (
      existing &&
      (sameProcess(existing.ownerPid, existing.ownerIdentity) ||
        sameProcess(existing.electronPid, existing.electronIdentity))
    )
      fail(`this worktree's instance is already running: ${show(existing)}`);
    if (!existsSync(join(desktopDir, "dist-electron/main.cjs")))
      fail("app not built: run pnpm build");

    // --keep-user-data relaunches on the folder a `stop --keep-user-data` left, to test a restart.
    const keptUserData = userDataPath;
    const keep = args.includes("--keep-user-data");
    if (keep && !existsSync(keptUserData))
      fail("no kept userData; run stop --keep-user-data first");

    const state = {
      ownerPid: process.pid,
      ownerIdentity: processIdentity(process.pid),
      worktree,
      userData: keptUserData,
      ...(scenarioOwner && { scenarioOwner }),
    };
    const save = () => publishState(state);
    try {
      publishState(state, true);
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      fail("this worktree has an instance record; run stop before relaunching");
    }
    let stopping = false;
    let ownsScratch = false;
    const shutdown = async (code) => {
      if (stopping) return;
      stopping = true;
      await stopChildren();
      if (ownsScratch) await releaseUserData(keptUserData);
      process.exit(code);
    };
    process.on("SIGINT", () => void shutdown(130));
    process.on("SIGTERM", () => void shutdown(0));
    process.on("SIGHUP", () => void shutdown(129));

    try {
      const userData = keep
        ? (await claimScratch(keptUserData)).userData
        : await prepareUserData("voice-verify");
      ownsScratch = true;
      if (stopping) return;
      if (args.includes("--seed")) (await import("./sweep.mjs")).seedUserData(userData);
      const fakeMicrophonePath = join(userData, "capture.wav");
      const meetingMicPath = join(userData, "meeting-mic.wav");
      const meetingSystemPath = join(userData, "meeting-system.wav");
      const calendarPath = join(userData, "calendar.json");
      const logPath = join(userData, "main.log");
      const { child, ports: announced } = launchVoice(userData, {
        inspect: true,
        env: {
          VOICE_HELPER_TEST_AUDIO: fakeMicrophonePath,
          VOICE_HELPER_TEST_MEETING_MIC: meetingMicPath,
          VOICE_HELPER_TEST_MEETING_SYSTEM: meetingSystemPath,
          VOICE_HELPER_TEST_MEETING_SPEED: String(MEETING_FIXTURE_SPEED),
          VOICE_HELPER_TEST_CALENDAR: calendarPath,
        },
      });
      child.stdout.on("data", (chunk) => appendFileSync(logPath, chunk));
      child.stderr.on("data", (chunk) => appendFileSync(join(userData, "stderr.log"), chunk));
      child.on("exit", (code, signal) => {
        if (stopping) return;
        console.error(
          `voice-verify: Voice exited (code ${code}, signal ${signal}); see ${logPath}`,
        );
        void shutdown(1);
      });
      Object.assign(state, {
        electronPid: child.pid,
        electronIdentity: processIdentity(child.pid),
        userData,
        fakeMicrophonePath,
        meetingMicPath,
        meetingSystemPath,
        calendarPath,
        logPath,
      });
      save();

      const ports = await announced;
      const runId = new Date().toISOString().replace(/[:.]/g, "-");
      Object.assign(state, {
        port: ports.DevTools,
        inspectPort: ports.Debugger,
        runId,
        evidence: join(evidenceRoot, runId),
      });
      save();
      const hub = await Page.connect(state.port, "hub.html");
      await Page.connect(state.port, "pill.html").then((pill) => pill.close());
      const snapshots = await snapshotStream(hub);
      const permissions = await snapshots.waitFor(
        (s) => s.permissions.accessibility !== "notDetermined",
        {
          timeoutMs: 15_000,
          label: "permission report",
        },
      );
      let models;
      try {
        models = (
          await snapshots.waitFor(
            (s) =>
              ["ready", "failed"].includes(s.models.asr.state) &&
              ["ready", "failed", "installed"].includes(s.models.cleanup.state),
            { timeoutMs: 180_000, label: "models settled" },
          )
        ).models;
      } catch {
        models = snapshots.items.at(-1).models;
      }
      hub.close();
      out({ ready: true, ...state, permissions: permissions.permissions, models });
    } catch (error) {
      console.error(
        `voice-verify: launch failed: ${error.message}; see main.log and stderr.log in ${state.userData}`,
      );
      await shutdown(1);
    }
  },

  stop() {
    const result = spawnSync(
      "/usr/bin/lockf",
      [
        "-k",
        "-t",
        "0",
        `${statePath}.stop-lock`,
        process.execPath,
        fileURLToPath(import.meta.url),
        "_stop",
        ...args,
      ],
      { stdio: "inherit" },
    );
    if (result.error) throw result.error;
    if (result.status === 75) fail("stop already in progress; retry after it finishes");
    if (result.status !== 0) process.exit(result.status ?? 1);
  },

  async _stop() {
    const state = readState();
    if (!state) return out("no verify instance recorded");
    if (scenarioOwner && state.scenarioOwner !== scenarioOwner)
      fail("refusing to stop an instance owned by another run");
    const keep = args.includes("--keep-user-data");
    if (sameProcess(state.ownerPid, state.ownerIdentity)) {
      process.kill(state.ownerPid, "SIGTERM");
      for (let i = 0; i < 100 && sameProcess(state.ownerPid, state.ownerIdentity); i += 1) {
        await sleep(100);
      }
    }
    if (sameProcess(state.ownerPid, state.ownerIdentity))
      throw new Error("verify owner did not stop; instance record and userData retained");
    if (sameProcess(state.electronPid, state.electronIdentity)) {
      signalGroup(state.electronPid, "SIGTERM");
      await sleep(3000);
      if (sameProcess(state.electronPid, state.electronIdentity))
        signalGroup(state.electronPid, "SIGKILL");
      for (let i = 0; i < 100 && sameProcess(state.electronPid, state.electronIdentity); i += 1)
        await sleep(50);
      if (sameProcess(state.electronPid, state.electronIdentity))
        throw new Error("verify Electron did not stop; instance record and userData retained");
    }
    if (readState()?.ownerPid === state.ownerPid) {
      const claim = await claimScratch(userDataPath);
      await claim.release({ remove: !keep });
      rmSync(statePath, { force: true });
    }
    out({
      stopped: state.runId ?? "launching",
      evidence: state.evidence && existsSync(state.evidence) ? state.evidence : "none captured",
      ...(keep && { keptUserData: state.userData }),
    });
  },

  async scenario() {
    const [name, ...flags] = args;
    const languageFlag = flags.find((flag) => flag.startsWith("--language="));
    if (flags.length !== (languageFlag ? 1 : 0))
      fail("usage: scenario <name> [--language=<language>]");
    const language = languageFlag?.slice("--language=".length) ?? "en";
    const scenario = scenarioNamed(name, language);
    const prerequisites = scenarioPrerequisites(await commands.doctor({ print: false }));
    const blocked = () => Object.values(prerequisites).some((items) => items.length > 0);
    if (blocked()) {
      out({ scenario: name, language, status: "BLOCKED", prerequisites });
      fail("BLOCKED: resolve the reported scenario prerequisites first");
    }

    const token = randomUUID();
    const ownershipFlag = `--scenario-owner=${token}`;
    const abort = new AbortController();
    let rejectInterrupt;
    const interrupted = new Promise((_, reject) => {
      rejectInterrupt = reject;
    });
    const wait = (promise) => Promise.race([promise, interrupted]);
    // The handlers stay until the command exits: a second Ctrl+C must not leave the instance running
    // or end the command by signal instead of with its scenario status.
    const interrupt = (signal) => {
      if (abort.signal.aborted) {
        console.error(`voice-verify: ${signal} ignored; the scenario is tearing down its instance`);
        return;
      }
      const error = new Error("scenario interrupted");
      abort.abort(error);
      rejectInterrupt(error);
    };
    process.on("SIGINT", interrupt);
    process.on("SIGTERM", interrupt);
    process.on("SIGHUP", interrupt);
    let state;
    let readiness;
    let hub;
    let cleanupWrapped = false;
    let failure;
    const sessions = [];
    try {
      const launcher = start(
        process.execPath,
        [fileURLToPath(import.meta.url), "launch", ownershipFlag],
        {
          stdio: ["ignore", "pipe", "inherit"],
        },
      );
      let output = "";
      launcher.stdout.on("data", (chunk) => {
        output += chunk;
      });
      let launchError;
      launcher.on("error", (error) => {
        launchError = error;
      });
      state = await wait(
        poll(
          () => {
            abort.signal.throwIfAborted();
            if (launchError) throw launchError;
            if (launcher.exitCode !== null || launcher.signalCode !== null)
              throw new Error("scenario launch exited before readiness");
            let ready;
            try {
              ready = JSON.parse(output);
            } catch {
              return undefined;
            }
            return ready.ready ? ready : undefined;
          },
          240_000,
          "scenario launch readiness",
        ),
      );
      if (state.scenarioOwner !== token) fail("scenario launch returned another run's instance");
      requireInstance(token);

      hub = await wait(Page.connect(state.port, "hub.html"));
      await wait(
        hub.evaluate(`window.voice.updateSettings(${show(scenarioSettings(name, language))})`),
      );
      const snapshots = await wait(snapshotStream(hub));
      const snapshot = await wait(
        snapshots
          .waitFor(
            (s) => unreadyModels(s.models, language).every(([, model]) => model.state === "failed"),
            { timeoutMs: 180_000, label: "scenario models" },
          )
          .catch(() => snapshots.items.at(-1)),
      );
      readiness = { models: snapshot.models, permissions: snapshot.permissions };
      prerequisites.models = unreadyModels(snapshot.models, language);
      prerequisites.permissions =
        snapshot.permissions.accessibility === "granted"
          ? []
          : [["accessibility", snapshot.permissions.accessibility]];
      prerequisites.desktop = otherVoiceProcesses(state.userData);
      if (blocked())
        throw new VerificationBlocked(
          "models, Accessibility, or exclusive desktop access unavailable",
          prerequisites,
        );

      if (name === "cleanup-failure") {
        requireInstance(token);
        cleanupWrapped = true;
        await wait(
          evaluateInMain(
            state.inspectPort,
            `(() => {
          const test = globalThis.voiceTest;
          if (test.__verifyCleanup) throw new Error("cleanup probe already installed");
          const original = test.cleanup.clean;
          const counts = { failures: 0, successes: 0 };
          test.__verifyCleanup = { read: () => ({ ...counts }) };
          test.cleanup.clean = async (...args) => {
            if (counts.failures === 0) {
              counts.failures++;
              throw new Error("Synthetic cleanup rejection");
            }
            const result = await original.apply(test.cleanup, args);
            counts.successes++;
            return result;
          };
          return true;
        })()`,
          ),
        );
      }

      const dictate = async (check) => {
        abort.signal.throwIfAborted();
        requireInstance(token);
        const previousIds = await wait(
          hub.evaluate("window.voice.getHistory().then(h => h.entries.map(e => e.id))"),
        );
        const result = await runVerifier(
          ["dictate", dictations[language].fixture, "--key=toggle", ownershipFlag],
          {
            signal: abort.signal,
          },
        );
        abort.signal.throwIfAborted();
        requireInstance(token);
        const probe = cleanupWrapped
          ? await wait(
              evaluateInMain(state.inspectPort, "globalThis.voiceTest.__verifyCleanup.read()"),
            )
          : undefined;
        sessions.push({ ...result, previousIds, ...(probe && { probe }) });
        check(result, previousIds, probe, language);
      };
      await dictate(scenario.assert);
      if (scenario.assertRecovery) await dictate(scenario.assertRecovery);
    } catch (error) {
      failure = error;
      if (error instanceof VerificationBlocked) Object.assign(prerequisites, error.prerequisites);
    } finally {
      try {
        try {
          hub?.close();
        } finally {
          await stopChildren();
          if (readState()?.scenarioOwner === token) await runVerifier(["stop", ownershipFlag]);
        }
      } catch (error) {
        failure = new AggregateError([failure, error].filter(Boolean), "scenario teardown failed");
      }
    }
    const report = {
      scenario: name,
      language,
      status: failure ? (failure instanceof VerificationBlocked ? "BLOCKED" : "FAIL") : "PASS",
      worktree,
      prerequisites,
      readiness,
      sessions,
      ...(failure && { error: failure.stack }),
    };
    if (state?.evidence) {
      mkdirSync(state.evidence, { recursive: true });
      report.evidence = join(state.evidence, `scenario-${name}-${language}.json`);
      writeFileSync(report.evidence, JSON.stringify(report, null, 2));
    }
    out(report);
    if (failure) throw failure;
  },

  async snapshot() {
    const hub = await connect("hub");
    out(await hub.evaluate("window.voice.getSnapshot()"));
    hub.close();
  },

  async text() {
    const hub = await connect("hub");
    out(
      await hub.evaluate(`(() => {
        const modal = document.querySelector("[data-app-modal][data-open]");
        const nav = (modal ?? document.querySelector("aside"))?.querySelector("nav");
        const current = nav?.querySelector('[aria-current="page"]');
        const content = modal
          ? [...modal.children].filter((part) => !part.contains(nav)).map((part) => part.innerText).join("\\n")
          : document.querySelector("main").innerText;
        return "[" + (nav?.getAttribute("aria-label") ?? "?") + " nav" + (current ? " > " + (current.getAttribute("aria-label") ?? current.textContent.trim()) : "") + "]\\n" + content;
      })()`),
    );
    hub.close();
  },

  async eval() {
    const [which, expression] = args;
    if (!PAGES.has(which) || !expression) fail("usage: eval <hub|pill|notepad> <expression>");
    const page = await connect(which);
    out(await page.evaluate(expression));
    page.close();
  },

  async callback() {
    const [code] = args;
    if (!code) fail("usage: callback <code>");
    const state = requireInstance();
    const url = `com.codlume.voice://auth/callback#token=${code}`;
    // The landing page opens this URL. A development build cannot receive it from macOS, so the
    // main-process test hook emits the same open-url event the OS would.
    await evaluateInMain(state.inspectPort, `globalThis.voiceTest.openUrl(${show(url)})`);
    out({ delivered: url.replace(/#token=.*/, "#token=<code>") });
  },

  async menu() {
    const [id] = args;
    if (!id) fail("usage: menu <menu item id>");
    // CDP key events never reach the native menu, so this chooses the item the way its shortcut does.
    await evaluateInMain(
      requireInstance().inspectPort,
      `globalThis.voiceTest.clickMenuItem(${show(id)})`,
    );
    out({ clicked: id });
  },

  async tray() {
    const [id] = args;
    const inspectPort = requireInstance().inspectPort;
    // No script can click the menu bar, so this lists or chooses the tray menu's items in main.
    if (id) await evaluateInMain(inspectPort, `globalThis.voiceTest.clickTrayItem(${show(id)})`);
    out({
      ...(id ? { clicked: id } : {}),
      items: await evaluateInMain(inspectPort, "globalThis.voiceTest.trayItems()"),
    });
  },

  async reopen() {
    const state = requireInstance();
    const hubOpen = async () =>
      (await (await fetch(`http://127.0.0.1:${state.port}/json`)).json()).some((target) =>
        target.url.endsWith("hub.html"),
      );
    const hub = await connect("hub");
    await hub.evaluate("window.close()").catch(() => {});
    hub.close();
    for (let i = 0; i < 50 && (await hubOpen()); i += 1) {
      await sleep(100);
    }
    if (await hubOpen()) fail("the Voice window did not close");
    // Opening Voice again starts a second copy, which hands over to the running one through the
    // single-instance lock. The running copy then shows its window, as for a user.
    const second = openSecondCopy(state);
    for (let i = 0; i < 100 && !(await hubOpen()); i += 1) {
      await sleep(100);
    }
    if (!(await hubOpen())) fail("the Voice window did not come back");
    out({ reopened: true, secondCopyExit: second.status });
  },

  async front() {
    // A covered window reports visibilityState "hidden" and stops animation frames, so closing
    // dialogs, menus, and outgoing tab panels stay in the DOM until it is painted again.
    await evaluateInMain(
      requireInstance().inspectPort,
      `(() => {
        const { app, BrowserWindow } = process.mainModule.require("electron");
        const hub = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith("hub.html"));
        if (!hub) throw new Error("no Voice window; run reopen");
        app.focus({ steal: true });
        hub.show();
        hub.focus();
      })()`,
    );
    const hub = await connect("hub");
    await waitOn(hub, 'document.visibilityState === "visible"', 5000);
    hub.close();
    out({ front: true });
  },

  async "second-instance"() {
    const [code] = args;
    if (!code) fail("usage: second-instance <code>");
    const state = requireInstance();
    // The copy must lose the single-instance lock, hand its argv to the instance, and exit.
    const url = `com.codlume.voice://auth/callback#token=${code}`;
    const started = Date.now();
    const second = openSecondCopy(state, url);
    out({
      delivered: url.replace(/#token=.*/, "#token=<code>"),
      secondInstance: {
        pid: second.pid,
        exitCode: second.status,
        signal: second.signal,
        ms: Date.now() - started,
      },
      firstInstanceAlive: alive(state.electronPid),
    });
  },

  async wait() {
    const [which, expression, timeout = "10000"] = args;
    if (!PAGES.has(which) || !expression)
      fail("usage: wait <hub|pill|notepad> <expression> [timeoutMs]");
    const page = await connect(which);
    try {
      out(await waitOn(page, expression, Number(timeout)));
    } finally {
      page.close();
    }
  },

  async click() {
    const [target, which = "hub"] = args;
    if (!target) fail("usage: click <accessible name | css:selector> [hub|pill|notepad]");
    const page = await connect(which);
    try {
      const result = await waitOn(page, clickExpression(target), 5000);
      if (result.ambiguous)
        fail(
          `${show(target)} matches ${result.ambiguous.length} elements: ${show(result.ambiguous)}`,
        );
      out(result);
    } finally {
      page.close();
    }
  },

  async type() {
    const [target, ...words] = args;
    if (!target || words.length === 0) fail("usage: type <css:selector> <text...>");
    const selector = target.replace(/^css:/, "");
    const text = words.join(" ");
    const page = await connect("hub");
    try {
      const matches = await page.evaluate(`(() => {
        const matches = [...document.querySelectorAll(${show(selector)})].filter(${visible});
        if (matches.length === 1) matches[0].focus();
        return { count: matches.length, focused: matches.length === 1 && document.activeElement === matches[0] };
      })()`);
      if (matches.count !== 1)
        fail(`${show(selector)} matches ${matches.count} visible elements; expected one`);
      if (!matches.focused) fail(`${show(selector)} did not take focus`);
      // insertText goes through the browser's input pipeline, so React sees it as a paste.
      await page.call("Input.insertText", { text });
      out({ typed: text.length });
    } finally {
      page.close();
    }
  },

  async key() {
    const [code, ...modifiers] = args;
    if (!code) fail("usage: key <code> [option|shift|control|command…]");
    let events;
    try {
      events = keyEvents(code, modifiers);
    } catch (error) {
      fail(error.message);
    }
    const page = await connect("hub");
    try {
      for (const event of events) await page.call("Input.dispatchKeyEvent", event);
      out({ pressed: code, modifiers });
    } finally {
      page.close();
    }
  },

  async browser() {
    const [googleCode = "ada-lovelace"] = args;
    const urlFile = join(requireInstance().userData, "sign-in-url.txt");
    if (!existsSync(urlFile)) fail("no pending sign-in; click Sign in with Google first");
    const signInUrl = readFileSync(urlFile, "utf8").trim();
    // A pending URL is good for one browser visit, like a real tab.
    rmSync(urlFile);
    const play = spawnSync(
      process.execPath,
      [
        join(repoDir, "apps/api/scripts/play-browser.mjs"),
        "--base",
        new URL(signInUrl).origin,
        "--init-url",
        signInUrl,
        "--code",
        googleCode,
      ],
      { encoding: "utf8" },
    );
    if (play.status !== 0) fail(`play-browser.mjs failed:\n${play.stdout}${play.stderr}`);
    out(play.stdout.trim());
  },

  async record() {
    const [name, pageName = "hub"] = args;
    if (!name) fail("usage: record <name> [hub|pill]");
    const output = join(evidenceDir(), `${name}.mp4`);
    const page = await connect(pageName);
    const framesDir = mkdtempSync(join(tmpdir(), `voice-verify-${name}-`));
    const frames = [];
    page.on("Page.screencastFrame", ({ data: png, metadata, sessionId }) => {
      const file = join(framesDir, `${String(frames.length).padStart(6, "0")}.png`);
      writeFileSync(file, Buffer.from(png, "base64"));
      frames.push({ file, at: metadata.timestamp });
      void page.call("Page.screencastFrameAck", { sessionId });
    });
    await page.call("Page.startScreencast", {
      format: "png",
      everyNthFrame: 1,
      maxWidth: 960,
      maxHeight: 640,
    });
    out({ recording: output, pid: process.pid, stop: `kill -TERM ${process.pid}` });
    await new Promise((stopRecording) => {
      process.once("SIGINT", stopRecording);
      process.once("SIGTERM", stopRecording);
      void page.closed.then(stopRecording);
    });
    const stoppedAt = Date.now() / 1000;
    await Promise.race([page.call("Page.stopScreencast"), sleep(1000)]).catch(() => {});
    page.close();
    if (frames.length === 0) fail(`no frames captured; ${framesDir} is empty`);

    // The concat demuxer drops the last entry's duration unless the file is listed once more.
    const list = frames.flatMap(({ file, at }, index) => [
      `file '${file}'`,
      `duration ${Math.max(0.04, (frames[index + 1]?.at ?? stoppedAt) - at).toFixed(3)}`,
    ]);
    list.push(`file '${frames.at(-1).file}'`);
    const listPath = join(framesDir, "list.txt");
    writeFileSync(listPath, `${list.join("\n")}\n`);
    const ffmpeg = spawnSync(
      "ffmpeg",
      [
        "-y",
        "-loglevel",
        "error",
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        listPath,
        "-fps_mode",
        "vfr",
        "-pix_fmt",
        "yuv420p",
        "-vf",
        "scale=trunc(iw/2)*2:trunc(ih/2)*2",
        output,
      ],
      { encoding: "utf8" },
    );
    if (ffmpeg.error?.code === "ENOENT")
      return out({ frames: framesDir, count: frames.length, note: "ffmpeg not found" });
    if (ffmpeg.status !== 0) fail(`ffmpeg failed; frames kept in ${framesDir}\n${ffmpeg.stderr}`);
    rmSync(framesDir, { recursive: true, force: true });
    out({ video: output, frames: frames.length, seconds: +(stoppedAt - frames[0].at).toFixed(1) });
  },

  async sweep() {
    const dir = args.find((arg) => !arg.startsWith("--"));
    const option = (name) => args.find((arg) => arg.startsWith(`--${name}=`))?.split("=")[1];
    const theme = option("theme") ?? "both";
    if (!dir || !["dark", "light", "both"].includes(theme))
      fail("usage: sweep <dir> [--theme=dark|light|both] [--only=name,…]");
    const only = option("only")?.split(",");
    // Loaded here, not at the top: sweep data comes from the bench, and doctor must start cold.
    const { SHOTS, SWEEP_SETTINGS, SWEEP_WINDOW } = await import("./sweep.mjs");
    const shots = SHOTS.filter(({ name }) => !only || only.includes(name));
    const state = requireInstance();
    await evaluateInMain(
      state.inspectPort,
      `(() => {
        const { app, BrowserWindow } = process.mainModule.require("electron");
        const hub = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith("hub.html"));
        if (!hub) throw new Error("no Voice window; run reopen");
        hub.setContentSize(${SWEEP_WINDOW.width}, ${SWEEP_WINDOW.height});
        // Keeps painting and timers running when another window covers the hub.
        hub.webContents.setBackgroundThrottling(false);
        app.focus({ steal: true });
        hub.show();
        hub.focus();
      })()`,
    );
    const hub = await connect("hub");
    const settle = () => hub.evaluate(SETTLE);
    const run = async ([step, ...rest]) => {
      if (step === "click") {
        const result = await waitOn(hub, clickExpression(rest[0]), 5000).catch(() =>
          fail(`no enabled ${show(rest[0])} to click`),
        );
        if (result.ambiguous) fail(`${show(rest[0])} matches ${show(result.ambiguous)}`);
      } else if (step === "key") {
        for (const event of keyEvents(rest[0], rest.slice(1)))
          await hub.call("Input.dispatchKeyEvent", event);
      } else if (step === "type") {
        await waitOn(
          hub,
          `document.querySelector(${show(rest[0].replace(/^css:/, ""))})?.focus() ?? true`,
          5000,
        );
        await hub.call("Input.insertText", { text: rest[1] });
      } else if (step === "eval") {
        await hub.evaluate(rest[0]);
      } else fail(`unknown sweep step ${step}`);
      await settle();
    };
    // Escape closes the topmost popup, dialog, or Settings, as it does for a user.
    const reset = async () => {
      for (let i = 0; i < 5 && (await hub.evaluate(OPEN_POPUP)); i += 1)
        await run(["key", "Escape"]);
      await run(["click", "Home"]);
      await hub.evaluate(
        'document.querySelectorAll("main, main *").forEach((el) => el.scrollTop && (el.scrollTop = 0))',
      );
    };
    const failed = [];
    let saved = 0;
    try {
      await hub.evaluate(`window.voice.updateSettings(${show(SWEEP_SETTINGS)})`);
      for (const mode of theme === "both" ? ["dark", "light"] : [theme]) {
        await hub.evaluate(`window.voice.updateSettings({ theme: ${show(mode)} })`);
        await waitOn(hub, `matchMedia("(prefers-color-scheme: ${mode})").matches`, 5000);
        mkdirSync(join(dir, mode), { recursive: true });
        for (const shot of shots) {
          try {
            await reset();
            for (const step of shot.steps) await run(step);
            const page = shot.page === "pill" ? await connect("pill") : hub;
            const { data } = await page.call("Page.captureScreenshot", { format: "png" });
            if (page !== hub) page.close();
            writeFileSync(join(dir, mode, `${shot.name}.png`), Buffer.from(data, "base64"));
            saved += 1;
            for (const step of shot.after ?? []) await run(step);
          } catch (error) {
            failed.push({ theme: mode, shot: shot.name, error: error.message });
          }
        }
      }
    } finally {
      await hub.evaluate('window.voice.updateSettings({ theme: "system" })').catch(() => {});
      hub.close();
    }
    out({ dir, saved, failed });
    if (failed.length > 0) process.exitCode = 1;
  },

  async shot() {
    const [name, which = "hub"] = args;
    if (!name) fail("usage: shot <name> [hub|pill|notepad]");
    const page = await connect(which);
    const { data } = await page.call("Page.captureScreenshot", { format: "png" });
    page.close();
    const path = join(evidenceDir(), `${name}.png`);
    writeFileSync(path, Buffer.from(data, "base64"));
    out(path);
  },

  clipboard() {
    const [action] = args;
    if (action === "save") {
      // A second save would replace the user's clipboard with whatever a recipe copied since.
      try {
        writeFileSync(savedClipboardPath, JSON.stringify(saveClipboard()), {
          mode: 0o600,
          flag: "wx",
        });
      } catch (error) {
        if (error.code === "EEXIST") fail("a saved clipboard is waiting; run clipboard restore");
        throw error;
      }
      out({ saved: true });
    } else if (action === "restore") {
      if (!existsSync(savedClipboardPath)) fail("no saved clipboard; run clipboard save first");
      const restored = restoreClipboard(JSON.parse(readFileSync(savedClipboardPath, "utf8")));
      rmSync(savedClipboardPath);
      out({ restored });
    } else {
      fail("usage: clipboard save|restore");
    }
  },

  async note() {
    const [name, ...rest] = args;
    if (!name || rest.length === 0) fail("usage: note <name> <text...>");
    const path = join(evidenceDir(), `${name}.txt`);
    appendFileSync(path, `${rest.join(" ")}\n`);
    out(path);
  },

  async meeting() {
    const [source = "meeting-mic.wav", ...flags] = args.filter(
      (arg) => !arg.startsWith("--scenario-owner="),
    );
    const unknown = flags.find(
      (flag) =>
        !["--no-system", "--summary", "--calendar"].includes(flag) && !flag.startsWith("--system="),
    );
    if (unknown)
      fail(
        `unknown meeting flag ${unknown}; use --system=<file>, --no-system, --summary or --calendar`,
      );
    const keyed = source.endsWith(".wav") ? null : await keyedMeeting(source);
    const mic = keyed?.mic ?? source;
    const withSystem = !flags.includes("--no-system");
    const withSummary = flags.includes("--summary");
    const withCalendar = flags.includes("--calendar");
    const system =
      flags.find((flag) => flag.startsWith("--system="))?.slice("--system=".length) ??
      keyed?.system ??
      "meeting-system.wav";
    const state = requireInstance();
    if (!state.meetingMicPath) fail("this instance was launched before meeting support; relaunch");
    if (withCalendar && !state.calendarPath)
      fail("this instance was launched before calendar support; relaunch");
    const fixtures = [[join(fixturesDir, mic), state.meetingMicPath]];
    if (withSystem) fixtures.push([join(fixturesDir, system), state.meetingSystemPath]);
    for (const [fixture] of fixtures) {
      if (!existsSync(fixture)) fail(`missing fixture ${fixture}; run node scripts/fixtures.mjs`);
    }
    const turnsPath = join(fixturesDir, mic.replace(/-mic(-[\w-]+)?\.wav$/, "-turns.json"));
    const turns = existsSync(turnsPath) ? JSON.parse(readFileSync(turnsPath, "utf8")) : null;
    const playMs = Math.max(
      ...fixtures.map(
        ([path]) => statSync(path).size / MEETING_FIXTURE_BYTES_PER_MS / MEETING_FIXTURE_SPEED,
      ),
    );
    const hub = await connect("hub");
    const logOffset = statSync(state.logPath).size;
    const newLog = () =>
      readFileSync(state.logPath).subarray(logOffset).toString("utf8").split("\n");
    const endedFixtures = () =>
      newLog().filter((line) => line.includes("helper info: meeting fixture ended")).length;
    const call = (expression) => hub.evaluate(expression);
    try {
      for (const [fixture, path] of fixtures) copyFileSync(fixture, path);
      if (withCalendar) {
        writeFileSync(state.calendarPath, JSON.stringify(calendarFixture(Date.now())));
        await call("window.voice.updateMeetingsSettings({ nameFromCalendar: true })");
      }
      const startedAt = performance.now();
      const started = await call("window.voice.startMeeting()");
      if (started.kind !== "ok") fail(`startMeeting: ${JSON.stringify(started)}`);
      const id = JSON.stringify(started.id);
      const status = () =>
        call(
          `window.voice.getMeetings().then((s) => s.meetings.find((m) => m.id === ${id})?.status.kind ?? null)`,
        );
      // Every live segment with when it first showed, until the final pass replaces them.
      const live = new Map();
      let replaced = false;
      const watchLive = async () => {
        if (replaced) return;
        const transcript = await call(`window.voice.getMeeting(${id}).then((d) => d.transcript)`);
        const segments = transcript.filter((entry) => entry.kind === "segment");
        const keys = new Set(
          segments.map((entry) => `${entry.source}@${entry.startMs}:${entry.text}`),
        );
        if ([...live.keys()].some((key) => !keys.has(key))) {
          replaced = true;
          return;
        }
        const now = performance.now() - startedAt;
        for (const entry of segments) {
          const key = `${entry.source}@${entry.startMs}:${entry.text}`;
          if (!live.has(key)) live.set(key, { ...entry, arrivedMs: Math.round(now) });
        }
      };
      const recording = await pollAsync(
        async () => ((await status()) === "recording" ? true : undefined),
        10_000,
        "meeting to record",
      );
      await pollAsync(
        async () => {
          await watchLive();
          return endedFixtures() >= fixtures.length ? true : undefined;
        },
        playMs + 60_000,
        "meeting fixtures to finish",
      );
      const liveBeforeStop = live.size;
      await call(`window.voice.stopMeeting(${id})`);
      const stoppedAt = performance.now();
      let finished = await pollAsync(
        async () => {
          await watchLive();
          const kind = await status();
          return ["ready", "confirmingShort"].includes(kind) ? kind : undefined;
        },
        120_000 + playMs,
        "meeting to finish",
      );
      if (finished === "confirmingShort") {
        await call(`window.voice.keepMeeting(${id})`);
        finished = await pollAsync(
          async () => ((await status()) === "ready" ? "ready" : undefined),
          120_000,
          "kept meeting to finish",
        );
      }
      let summary = null;
      if (withSummary) {
        const asked = await call(`window.voice.generateMeetingSummary(${id})`);
        if (asked.kind !== "ok") fail(`generateMeetingSummary: ${JSON.stringify(asked)}`);
        const summaryStartedAt = performance.now();
        const written = await pollAsync(
          () =>
            call(`window.voice.getMeetings().then((s) => {
              const meeting = s.meetings.find((m) => m.id === ${id});
              const done = meeting.status.kind !== "summarizing" &&
                ["ready", "failed"].includes(meeting.summary.kind);
              return done ? meeting.summary : undefined;
            })`),
          900_000,
          "meeting summary",
        );
        summary = { ms: Math.round(performance.now() - summaryStartedAt), ...written };
      }
      const detail = await call(`window.voice.getMeeting(${id})`);
      const folder = join(state.userData, "meetings", started.id);
      const finalSegments = detail.transcript.filter((entry) => entry.kind === "segment");
      const liveSegments = [...live.values()];
      // The desktop keeps no voiceprints, so they are read from the test-mode helper's log lines.
      const voiceprints = newLog().flatMap((line) => {
        const match = line.match(
          /helper info: meeting (\S+) speaker (\d+) spoke (\d+) ms, voiceprint: (\[.*\]|none)/,
        );
        return match?.[1] === started.id
          ? [
              {
                speaker: Number(match[2]),
                speechMs: Number(match[3]),
                embedding: match[4] === "none" ? null : JSON.parse(match[4]),
              },
            ]
          : [];
      });
      // How long after its speech ended each You line showed, in wall ms at the fixture speed.
      const youLatency = liveSegments
        .filter((entry) => entry.source === "mic")
        .map((entry) => Math.round(entry.arrivedMs - entry.endMs / MEETING_FIXTURE_SPEED));
      const speakerScore = turns && scoreSpeakers(turns, finalSegments, detail.meeting.speakers);
      const speakerOf = (speakerId) =>
        speakerId === "you" ? "You" : speakerScore?.clusters[speakerId]?.speaker;
      const result = {
        mic,
        system: withSystem && system,
        id: started.id,
        recording,
        liveEntriesBeforeStop: liveBeforeStop,
        status: finished,
        recordMs: Math.round(stoppedAt - startedAt),
        stopToReadyMs: Math.round(performance.now() - stoppedAt),
        firstYouLineMs: liveSegments.find((entry) => entry.source === "mic")?.arrivedMs ?? null,
        youLatencyMs: youLatency,
        filesAfter: readdirSync(folder).toSorted(),
        attendees: detail.meeting.attendees,
        speakers: detail.meeting.speakers.map((speaker) => speakerLine(speaker)),
        voiceprints,
        ...(turns && {
          live: scoreMeeting(turns, liveSegments),
          final: scoreMeeting(turns, finalSegments),
          speakerScore,
        }),
        ...(summary && {
          summary: {
            ...summary,
            ...(summary.kind === "ready" &&
              keyed?.key && {
                score: scoreSummary(
                  keyed.key,
                  "markdown" in summary.summary ? summary.summary.markdown : summary.summary,
                  speakerOf,
                ),
              }),
          },
        }),
        liveTranscript: liveSegments.map(
          (entry) =>
            `+${entry.arrivedMs} ${entry.source}@${Math.round(entry.startMs)}-${Math.round(entry.endMs)}: ${entry.text}`,
        ),
        transcript: detail.transcript.map((entry) =>
          entry.kind === "segment"
            ? `${entry.source === "system" && entry.speakerId ? entry.speakerId : entry.source}@${Math.round(entry.startMs)}-${Math.round(entry.endMs)}: ${entry.text}`
            : `[${entry.marker}@${Math.round(entry.atMs)}]`,
        ),
      };
      const path = join(evidenceDir(), `meeting-${mic.replace(/\.wav$/, "")}-${Date.now()}.json`);
      writeFileSync(path, JSON.stringify(result, null, 2));
      out({
        ...result,
        voiceprints: voiceprints.map(
          ({ speaker, speechMs, embedding }) =>
            `${speaker}: ${speechMs} ms of speech, ${embedding ? `${embedding.length} values [${embedding.slice(0, 4).join(", ")}, …]` : "no voiceprint"}`,
        ),
        evidence: path,
      });
    } finally {
      rmSync(state.meetingMicPath, { force: true });
      rmSync(state.meetingSystemPath, { force: true });
      if (state.calendarPath) rmSync(state.calendarPath, { force: true });
      hub.close();
    }
  },

  async dictate() {
    const [wav = "short.wav", ...flags] = args.filter(
      (arg) => !arg.startsWith("--scenario-owner="),
    );
    let parsed;
    try {
      parsed = parseDictateFlags(flags);
    } catch (error) {
      fail(error.message);
    }
    const { end, mode, app, asrDelayMs } = parsed;
    const state = requireInstance();
    const {
      check: checkAccess,
      fnpost,
      keyState,
    } = exclusiveDesktop(state, {
      recheckInstance: Boolean(scenarioOwner),
    });
    checkAccess();
    const fixture = join(fixturesDir, wav);
    if (!existsSync(fixture)) fail(`missing fixture ${fixture}; run node scripts/fixtures.mjs`);

    const hub = await connect("hub");
    const { settings } = await hub.evaluate("window.voice.getSnapshot()");
    const key = mode === "toggle" ? settings.toggleHotkey : settings.hotkey;
    if (!key) fail("--key=toggle needs a toggle key: set Settings > Shortcuts > Toggle dictation");
    // A toggle session starts and ends on a tap, a press and release; a hold session spans the press.
    let liftKey;
    const begin = () => {
      if (mode === "toggle") return fnpost(key);
      checkAccess();
      liftKey = holdKey(fnpostBinary, key);
    };
    const finish = () => {
      if (mode === "toggle") return fnpost(key);
      checkAccess();
      liftKey();
    };
    const snapshots = await snapshotStream(hub);
    const logOffset = statSync(state.logPath).size;
    const logLine = (pattern) =>
      readFileSync(state.logPath)
        .subarray(logOffset)
        .toString("utf8")
        .split("\n")
        .find((l) => pattern.test(l));
    const waitForLog = (pattern, timeoutMs, label) =>
      poll(() => logLine(pattern), timeoutMs, label);

    checkAccess();
    const { wait, release } = interruptible("dictation interrupted");
    let target;
    try {
      target = await electronTarget(state.userData, { wait });
      checkAccess();
      await wait(target.open());
      const newestEntry = () =>
        hub.evaluate("window.voice.getHistory().then((h) => h.entries[0] ?? null)");
      const previous = await wait(newestEntry());
      checkAccess();
      copyFileSync(fixture, state.fakeMicrophonePath);
      snapshots.skipToEnd();

      await wait(evaluateInMain(state.inspectPort, `globalThis.voiceTest.setTarget(${show(app)})`));
      if (asrDelayMs !== null) {
        await wait(
          evaluateInMain(state.inspectPort, `globalThis.voiceTest.setAsrDelay(${asrDelayMs})`),
        );
      }
      begin();
      const pressedAt = performance.now();
      const listening = await wait(
        snapshots.waitFor((s) => s.session.kind === "listening", {
          timeoutMs: 5000,
          label: "listening",
        }),
      );
      const after = snapshots.items.indexOf(listening) + 1;
      const earlyEnd =
        end === "audio" || end === "escape-processing"
          ? await wait(
              poll(
                () =>
                  logLine(/helper info: test\.audioFile ended$/)
                    ? null
                    : snapshots.items.slice(after).find((s) => s.session.kind !== "listening"),
                60_000,
                "fixture to finish",
              ),
            )
          : null;
      const captureEndedEarly = earlyEnd && {
        afterMs: Math.round(performance.now() - pressedAt),
        session: earlyEnd.session.kind,
        ...(mode === "hold" && { heldKey: keyState(key) }),
      };
      if (end === "escape") fnpost("escape");
      else finish();
      const heldMs = Math.round(performance.now() - pressedAt);
      if (end === "escape-processing") {
        await wait(
          snapshots.waitFor((s) => s.session.kind === "processing", {
            timeoutMs: 5000,
            label: "processing",
          }),
        );
        // Linger on processing as a user would, so a recording shows the state Escape leaves.
        await wait(sleep(1000));
        fnpost("escape");
      }
      let finalState;
      if (end === "escape") {
        finalState = await wait(
          snapshots.waitFor((s) => s.session.kind === "idle", {
            timeoutMs: 5000,
            label: "idle",
          }),
        );
        if (mode === "hold") finish();
      } else {
        finalState = await wait(
          snapshots.waitFor((s) => ["done", "idle"].includes(s.session.kind), {
            timeoutMs: 90_000,
            label: "done",
          }),
        );
      }
      const read = () => target.read();
      // A session without a transcript (escape, tooShort, empty) leaves the previous entry newest.
      const current = await wait(newestEntry());
      const latest = current?.id === previous?.id ? null : current;
      const landing =
        finalState.session.outcome?.kind === "inserted" && latest
          ? landedText(read, latest.text)
          : Promise.resolve({ text: await read(), landedMs: null });
      const [{ text: inserted, landedMs }, timing] = await wait(
        Promise.all([
          landing,
          end === "escape"
            ? null
            : waitForLog(/\[voice\] session \w+ outcome=/, 5000, "timing line").catch(() => null),
        ]),
      );
      const result = {
        fixture: wav,
        end,
        mode,
        hotkey: key,
        ...(app && { app }),
        cleanup: settings.cleanup,
        heldMs,
        ...(captureEndedEarly && { captureEndedEarly }),
        outcome: finalState.session.outcome ?? finalState.session.kind,
        inserted,
        landedMs,
        latest,
        timing: timing?.replace(/^.*\[voice\] /, "") ?? null,
      };
      const path = join(
        evidenceDir(),
        `dictate-${wav.replace(/\.wav$/, "")}-${mode}-${end}-${Date.now()}.json`,
      );
      writeFileSync(path, JSON.stringify(result, null, 2));
      out({ ...result, evidence: path });
      if (captureEndedEarly?.heldKey === "up") {
        throw new VerificationBlocked(
          `other input on this Mac released the synthetic ${key} hold, so the helper ended the session ${captureEndedEarly.afterMs} ms after the press; keep the keyboard, trackpad, and mouse idle during hold sessions, or use --key=toggle`,
          { desktop: ["input from another source during the hold"] },
        );
      }
      if (captureEndedEarly) {
        throw new Error(
          `capture ended by ${captureEndedEarly.afterMs} ms after the press, before ${wav} finished, before dictate ended it`,
        );
      }
    } finally {
      // Skips the contention check: a release cannot start a recording, and a held key must not outlive dictate.
      liftKey?.();
      if (!scenarioOwner || readState()?.scenarioOwner === scenarioOwner)
        rmSync(state.fakeMicrophonePath, { force: true });
      await target?.close();
      hub.close();
      await stopChildren();
      release();
    }
  },

  async transform() {
    let flags;
    try {
      flags = parseTransformFlags(args);
    } catch (error) {
      fail(error.message);
    }
    const { target: targetKind, keycode, escape } = flags;
    const state = requireInstance();
    const desktop = exclusiveDesktop(state);
    desktop.check();
    const hub = await connect("hub");
    const { wait, release } = interruptible("transform interrupted");
    let target;
    let clipboardSaved;
    try {
      const { settings, models } = await wait(hub.evaluate("window.voice.getSnapshot()"));
      const transform = optionShortcutTransform(settings.transforms, keycode);
      const snapshots = await snapshotStream(hub);
      const logOffset = statSync(state.logPath).size;
      clipboardSaved = saveClipboard();

      desktop.check();
      target =
        targetKind === "textedit"
          ? textEditTarget("transform")
          : await electronTarget(state.userData, { wait });
      const before = await armTransform({ hub, snapshots, target, wait });
      const pressed = await pressTransform({ desktop, snapshots, keycode, escape, wait });
      const followed = await followTransform({ snapshots, state, logOffset, pressed, wait });
      const { outcome, outcomeFrom } = resolveOutcome(followed.finished, followed.logged);
      const collected = await collectTransform({
        hub,
        target,
        outcome,
        pressedAt: pressed.pressedAt,
        clipboardSaved,
        wait,
      });

      const result = {
        target: targetKind,
        transform: transform.name,
        shortcut: { keycode, modifiers: ["option"], side: "left" },
        escapedAfterMs: pressed.escapedAfterMs,
        modelAtPress: models.transform.state,
        pill: pillSummary(followed.run, followed.finished),
        outcome,
        outcomeFrom,
        finishedMs: followed.finishedMs,
        before,
        after: collected.after,
        landedMs: collected.landedMs,
        lastTransform: collected.lastTransform,
        clipboardUnchanged: collected.clipboardUnchanged,
        logLine: followed.logged?.line ?? null,
      };
      const path = join(
        evidenceDir(),
        `transform-${targetKind}${escape ? "-escape" : ""}-${Date.now()}.json`,
      );
      writeFileSync(path, JSON.stringify(result, null, 2));
      out({ ...result, evidence: path });
      if (!outcome) fail("the run ended without a transformDone pill or a transform log line");
    } finally {
      try {
        await target?.close();
        if (clipboardSaved && restoreClipboard(clipboardSaved))
          console.error("restored the clipboard saved before the transform");
      } finally {
        hub.close();
        await stopChildren();
        release();
      }
    }
  },

  help() {
    out(`usage: node .claude/skills/verify/scripts/voice-verify.mjs <command>
  doctor                         read-only health report
  scenario <short-dictation|cleanup-failure|dictionary-word|snippet-expansion> [--language=en|pl|de|es]
                                 launch, assert synthetic dictation, and tear down an owned instance;
                                 only short-dictation takes a language other than en
  launch [--keep-user-data] [--seed]
                                 start this worktree's disposable instance (foreground; run in background);
                                 --keep-user-data reuses the userData a stop --keep-user-data left,
                                 --seed writes synthetic history and insights first
  stop [--keep-user-data]        tear down this worktree's instance; evidence survives,
                                 and with the flag so does the scratch userData
  snapshot                       full app snapshot JSON
  text                           current nav and visible page text, or Settings while it is open
  click <name|css:sel> [page]    click the one visible element with that accessible name
  type <css:sel> <text...>       focus the one visible hub element and insert text as a paste
  key <code> [modifier...]       press one key in the hub, e.g. key Digit1 option (modifiers: option shift control command)
  browser [google-code]          play the browser's part of a pending sign-in (apps/api/scripts/play-browser.mjs)
  callback <code>                deliver the landing page's com.codlume.voice:// URL to the main process
  menu <id>                      choose an application menu item by id, as its shortcut would
  tray [id]                      list the menu bar items, or choose one by id (meeting)
  second-instance <code>         launch a second Voice with that URL as its argument; print its exit
  reopen                         close the Voice window, then open Voice again (second copy hands over)
  front                          bring the Voice window in front of other apps and wait until it paints
  record <name> [hub|pill]       screencast the hub (or the Flow Bar) to <name>.mp4 until SIGTERM (foreground; run in background)
  wait <page> <expr> [ms]        poll a page expression until truthy
  eval <page> <expr>             evaluate in hub or pill, print the result
  shot <name> [page]             screenshot into the evidence dir
  sweep <dir> [--theme=dark|light|both] [--only=name,…]
                                 shoot every state in sweep.mjs into <dir>/<theme>/<name>.png
  note <name> <text...>          append text evidence
  clipboard save|restore         keep every type on the clipboard in a private file, then put it back
  meeting [<mic>.wav|<key>] [--system=<file>|--no-system] [--summary] [--calendar]
                                 play synthetic meeting audio, stop, and report the transcript;
                                 --calendar turns on Name speakers from my calendar and seeds a synthetic calendar whose event names Ada and Grace
  dictate [fixture.wav] [--end=audio|escape|escape-processing|immediate] [--key=hold|toggle] [--app=<bundleId>[@host]] [--asr-delay=<ms>]
                                 --app makes the helper report that target app for the session
                                 --asr-delay holds this session's final transcription for <ms> first
  transform [--target=electron|textedit] [--shortcut=<keycode>] [--escape]
                                 select a synthetic paragraph in the target, press Left Option+key, report the run`);
  },
};

try {
  if (!Object.hasOwn(commands, command)) fail(`unknown command ${command}; try help`);
  await commands[command]();
} catch (error) {
  if (["dictate", "transform"].includes(command) && error instanceof VerificationBlocked)
    out({ status: "BLOCKED", prerequisites: error.prerequisites, error: error.message });
  console.error(`voice-verify: ${error.stack}`);
  process.exitCode = 1;
}
if (command !== "launch") process.exit(process.exitCode ?? 0);
