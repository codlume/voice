#!/usr/bin/env node
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { fixturesDir } from "./fixtures.mjs";
import { electronTarget, textEditTarget } from "./targets.mjs";
import {
  assert,
  holdKey,
  landedText,
  launchVoice,
  Page,
  prepareUserData,
  releaseUserData,
  refuseIfVoiceIsRunning,
  repoDir,
  snapshotStream,
  stopChildren,
} from "./voice-app.mjs";

const helperDir = join(repoDir, "native/voice-helper");
const fnpost = join(helperDir, ".build/debug/fnpost");
const hotkey = "rightOption";

const hasSpeech = (text) => text.includes("Anna") && text.includes("Thursday");

const cases = [
  {
    name: "a-short-cleanup",
    wav: "short.wav",
    settings: { cleanup: { enabled: true } },
    end: "audio",
    target: "textedit",
    outcome: "inserted",
    check: ({ text, timing }) => {
      assert(hasSpeech(text), `document lacks Anna/Thursday: ${show(text)}`);
      assert(/^\p{Lu}/u.test(text), `document does not start with a capital: ${show(text)}`);
      assert(timing.cleanupMs !== undefined, "cleanup did not finish, so raw text was inserted");
    },
  },
  {
    name: "c-silence",
    wav: "silence.wav",
    settings: { cleanup: { enabled: true } },
    end: "audio",
    target: "textedit",
    outcome: "empty",
    check: ({ text, before }) => assert(text === before, `document changed: ${show(text)}`),
  },
  {
    name: "d-escape-cancels",
    wav: "short.wav",
    settings: { cleanup: { enabled: true } },
    end: "escape",
    target: "textedit",
    outcome: null,
    check: ({ text, before }) => assert(text === before, `document changed: ${show(text)}`),
  },
  {
    name: "e-too-short",
    wav: "short.wav",
    settings: { cleanup: { enabled: true } },
    end: "immediate",
    target: "textedit",
    outcome: "tooShort",
    check: ({ text, before }) => assert(text === before, `document changed: ${show(text)}`),
  },
  {
    name: "f-cleanup-off",
    wav: "short.wav",
    settings: { cleanup: { enabled: false } },
    end: "audio",
    target: "textedit",
    outcome: "inserted",
    check: ({ text, latest, timing }) => {
      const { raw, text: cleaned } = latest;
      assert(text === raw, `document ${show(text)} != raw transcript ${show(raw)}`);
      assert(cleaned === raw, `cleanup ran with cleanup off: ${show(cleaned)}`);
      assert(hasSpeech(raw), `raw transcript lacks Anna/Thursday: ${show(raw)}`);
      assert(timing.cleanupMs === undefined, `timing has cleanupMs=${timing.cleanupMs}`);
    },
  },
  {
    name: "g-electron-textarea",
    wav: "short.wav",
    settings: { cleanup: { enabled: true } },
    end: "audio",
    target: "electron",
    outcome: "inserted",
    check: ({ text }) => assert(hasSpeech(text), `textarea lacks Anna/Thursday: ${show(text)}`),
  },
];

const show = (value) => JSON.stringify(value);
const note = (message) => console.error(`[e2e] ${message}`);

function run(command, args, options = {}) {
  note(`$ ${command} ${args.join(" ")}`);
  const result = spawnSync(command, args, { cwd: repoDir, stdio: "inherit", ...options });
  if (result.status !== 0) throw new Error(`${command} ${args.join(" ")} exited ${result.status}`);
}

function activationType(pid) {
  const apps = execFileSync("lsappinfo", ["list"], { encoding: "utf8" });
  return new RegExp(`pid = ${pid} .*?type="([^"]+)"`).exec(apps)?.[1];
}

function wavDurationMs(buffer) {
  const tag = (at) => buffer.toString("ascii", at, at + 4);
  assert(tag(0) === "RIFF" && tag(8) === "WAVE", "fixture is not a RIFF WAVE file");
  let byteRate;
  let dataBytes;
  for (let at = 12; at + 8 <= buffer.length;) {
    const size = buffer.readUInt32LE(at + 4);
    if (tag(at) === "fmt ") byteRate = buffer.readUInt32LE(at + 16);
    if (tag(at) === "data") dataBytes = size;
    at += 8 + size + (size % 2);
  }
  assert(byteRate && dataBytes !== undefined, "fixture lacks a fmt or data chunk");
  return (dataBytes / byteRate) * 1000;
}

function parseTiming(line) {
  const [, id, outcome, rest] = /** @type {RegExpExecArray & [string, string, string, string]} */ (
    /\[voice\] session (\w+) outcome=(\w+)(.*)$/.exec(line)
  );
  const timing = { id, outcome };
  for (const [, key, value] of rest.matchAll(/(\w+)=(\d+)/g)) timing[key] = Number(value);
  return timing;
}

async function runCase(c, { snapshots, logs, hub, audioPath, targets }) {
  const target = targets[c.target];
  const wav = readFileSync(join(fixturesDir, c.wav));
  copyFileSync(join(fixturesDir, c.wav), audioPath);
  const wavMs = wavDurationMs(wav);

  await hub.evaluate(`window.voice.updateSettings(${show(c.settings)})`);
  const applied = await hub.evaluate(
    "window.voice.getSnapshot().then((s) => JSON.stringify(s.settings.cleanup))",
  );
  for (const [key, value] of Object.entries(c.settings.cleanup)) {
    assert(
      JSON.parse(applied)[key] === value,
      `settings.cleanup.${key} is not ${value}: ${applied}`,
    );
  }

  await target.open();
  const before = await target.read();
  const newestEntry = () =>
    hub.evaluate("window.voice.getHistory().then((h) => h.entries[0] ?? null)");
  const previous = await newestEntry();
  snapshots.skipToEnd();
  logs.skipToEnd();

  const release = holdKey(fnpost, hotkey);
  const pressedAt = performance.now();
  let heldMs;
  let snapshot;
  try {
    await snapshots.waitFor((s) => s.session.kind === "listening", {
      timeoutMs: 5000,
      label: `pill listening after ${hotkey} down`,
    });
    if (c.end === "audio") {
      await logs.waitFor((line) => line.endsWith("helper info: test.audioFile ended"), {
        timeoutMs: wavMs + 5000,
        label: `${c.wav} (${Math.round(wavMs)} ms) to finish streaming`,
      });
    }
    if (c.end === "escape") execFileSync(fnpost, ["escape"], { stdio: "ignore" });
    else release();
    heldMs = Math.round(performance.now() - pressedAt);

    if (c.end === "escape") {
      snapshot = await snapshots.waitFor((s) => s.session.kind === "idle", {
        timeoutMs: 5000,
        label: "pill idle after Escape",
      });
    } else {
      snapshot = await snapshots.waitFor((s) => s.session.kind === "done", {
        timeoutMs: 90_000,
        label: "pill done",
      });
    }
  } finally {
    release();
  }
  const outcome = snapshot.session.outcome ?? null;
  // A session without a transcript (escape, tooShort, empty) leaves the previous entry newest.
  const current = await newestEntry();
  const latest = current?.id === previous?.id ? null : current;
  assert(outcome?.kind !== "inserted" || latest, "inserted session added no history entry");
  const [{ text, landedMs }, timingLine] = await Promise.all([
    outcome?.kind === "inserted"
      ? landedText(target.read, latest.text)
      : { text: await target.read(), landedMs: null },
    c.end === "escape"
      ? null
      : logs.waitFor((line) => /\[voice\] session \w+ outcome=/.test(line), {
          timeoutMs: 5000,
          label: "session timing line",
        }),
  ]);
  const timing = timingLine && parseTiming(timingLine);
  try {
    assert(
      (outcome?.kind ?? null) === c.outcome,
      `outcome ${show(outcome)} != ${c.outcome} (held ${heldMs} ms, document ${show(text)})`,
    );
    c.check({ text, before, latest, timing });
  } finally {
    console.log(
      JSON.stringify({
        case: c.name,
        target: target.name,
        outcome,
        text,
        landedMs,
        heldMs,
        timing: timing && {
          startMs: timing.startMs,
          audioMs: timing.audioMs,
          asrMs: timing.asrMs,
          cleanupMs: timing.cleanupMs,
          insertMs: timing.insertMs,
          releaseToInsertMs: timing.releaseToInsertMs,
        },
      }),
    );
  }
}

async function main() {
  refuseIfVoiceIsRunning();
  run("swift", ["build", "--package-path", helperDir]);
  run("node", [join(repoDir, "scripts/fixtures.mjs")]);
  run("pnpm", ["build"]);

  const userData = await prepareUserData("voice-e2e");
  writeFileSync(join(userData, "settings.json"), JSON.stringify({ hotkey }));
  const audioPath = join(userData, "capture.wav");
  const targets = {};
  const pages = [];
  try {
    const { child, logs, ports } = launchVoice(userData, {
      env: { VOICE_HELPER_TEST_AUDIO: audioPath },
    });
    const { DevTools: port } = await ports;
    const hub = await Page.connect(port, "hub.html");
    pages.push(hub);
    const type = activationType(child.pid);
    assert(type === "Foreground", `Voice must stay in the Dock and Cmd-Tab, but is ${type}`);
    const snapshots = await snapshotStream(hub);

    const first = await snapshots.waitFor((s) => s.permissions.accessibility !== "notDetermined", {
      timeoutMs: 15_000,
      label: "permission report",
    });
    assert(
      first.permissions.accessibility === "granted",
      "Accessibility is not granted to the app running this script; the hotkey tap cannot install",
    );
    await logs.waitFor((line) => line.endsWith("helper info: hotkey tap installed"), {
      timeoutMs: 15_000,
      label: "hotkey tap installed",
    });
    await snapshots.waitFor(
      (s) => s.models.asr.state === "ready" && s.models.cleanup.state === "ready",
      { timeoutMs: 180_000, label: "speech and cleanup models ready" },
    );

    targets.textedit = textEditTarget("e2e");
    targets.electron = await electronTarget(userData);
    for (const c of cases) await runCase(c, { snapshots, logs, hub, audioPath, targets });
    note(`all ${cases.length} cases passed`);
  } finally {
    await teardown();
  }

  async function teardown() {
    const steps = [
      ...pages.map((page) => () => page.close()),
      ...Object.values(targets).map((target) => () => target.close()),
      stopChildren,
      () => releaseUserData(userData, { remove: true }),
    ];
    for (const step of steps) {
      try {
        await step();
      } catch (error) {
        note(`teardown: ${error instanceof Error ? error.message : error}`);
      }
    }
  }
}

await main();
