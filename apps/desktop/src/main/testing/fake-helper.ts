#!/usr/bin/env node
import { createInterface } from "node:readline";
import { createServer } from "node:net";
import { unlinkSync } from "node:fs";

type Action = "down" | "up" | "cancel" | "exit" | "stall";
type PermissionState = "granted" | "denied" | "notDetermined";
type Permissions = {
  microphone: PermissionState;
  accessibility: PermissionState;
  systemAudio: PermissionState | "unavailable";
  calendar: PermissionState | "unavailable";
};
type Config = {
  /** What `permissions.check` answers. A `permissions` line on the control socket replaces it. */
  permissions?: Partial<Permissions>;
  /** Fails every `capture.start` the way the real helper does when TCC refuses the mic. */
  captureFailure?: { reason: "permission" | "device" | "busy" | "unknown"; message: string };
  transcript?: string;
  startMs?: number;
  transcriptMs?: number;
  script?: { at: number; action: Action }[];
  control?: string;
  version?: number;
  selection?:
    | { outcome: "selected"; text: string; via?: "accessibility" | "copy" }
    | {
        outcome: "failed";
        reason: "noSelection" | "secureInput" | "noFocusedField" | "keysHeld" | "failed";
      };
};

for (const flag of ["--models-dir", "--state-dir"]) {
  if (process.argv.indexOf(flag) === -1 || process.argv.indexOf(flag) === process.argv.length - 1) {
    process.stderr.write("usage: voice-helper --models-dir <dir> --state-dir <dir>\n");
    process.exit(64);
  }
}

const config: Config = JSON.parse(process.env.VOICE_FAKE_HELPER ?? "{}");
const startedAt = Date.now();
let recording: { since: number; levels: NodeJS.Timeout } | null = null;
let target: unknown = null;
let captured: unknown = null;
const transcribing = new Map<string, NodeJS.Timeout>();
const permissions: Permissions = {
  microphone: "granted",
  accessibility: "granted",
  systemAudio: "notDetermined",
  calendar: "notDetermined",
  ...config.permissions,
};

const installedApps = [
  {
    bundleId: "com.apple.MobileSMS",
    name: "Messages",
    path: "/System/Applications/Messages.app",
    modifiedMs: 1,
    browser: false,
  },
  {
    bundleId: "com.tinyspeck.slackmacgap",
    name: "Slack",
    path: "/Applications/Slack.app",
    modifiedMs: 1,
    browser: false,
  },
  {
    bundleId: "com.google.Chrome",
    name: "Google Chrome",
    path: "/Applications/Google Chrome.app",
    modifiedMs: 1,
    browser: true,
  },
];

function emit(event: Record<string, unknown>) {
  process.stdout.write(`${JSON.stringify(event)}\n`);
}

function act(action: Action) {
  if (action === "exit") process.exit(3);
  if (action === "stall") return process.stdin.pause();
  emit({ type: "hotkey", action });
}

function handle(command: Record<string, unknown>) {
  const id = String(command.id ?? "");
  switch (command.type) {
    case "hotkey.configure":
      emit({ type: "log", level: "info", message: `hotkey configured: ${String(command.key)}` });
      return;
    case "permissions.check":
      emit({ type: "permissions", ...permissions });
      return;
    // Stands in for the user answering the system prompt with Allow.
    case "permissions.request": {
      const kind = command.kind as keyof Permissions;
      if (permissions[kind] === "notDetermined") permissions[kind] = "granted";
      emit({ type: "permissions", ...permissions });
      return;
    }
    case "asr.prepare":
      emit({ type: "asr.status", state: "ready" });
      return;
    case "capture.start":
      if (config.captureFailure) {
        const failure = config.captureFailure;
        setTimeout(() => emit({ type: "capture.failed", id, ...failure }), config.startMs ?? 30);
        return;
      }
      captured = target;
      target = null;
      setTimeout(() => {
        const startMs = config.startMs ?? 30;
        emit({ type: "capture.started", id, startMs });
        const levels = setInterval(
          () => emit({ type: "capture.level", id, level: Math.random() }),
          33,
        );
        recording = { since: Date.now(), levels };
      }, config.startMs ?? 30);
      return;
    case "capture.stop": {
      if (recording) clearInterval(recording.levels);
      const audioMs = recording ? Date.now() - recording.since : 0;
      recording = null;
      const pending = setTimeout(() => {
        transcribing.delete(id);
        emit({
          type: "transcript",
          id,
          text: config.transcript ?? "hello world",
          audioMs,
          asrMs: 40,
          speechMs: audioMs,
          target: captured,
        });
      }, config.transcriptMs ?? 40);
      transcribing.set(id, pending);
      return;
    }
    case "capture.cancel":
      if (recording) clearInterval(recording.levels);
      recording = null;
      clearTimeout(transcribing.get(id));
      transcribing.delete(id);
      emit({ type: "capture.cancelled", id });
      return;
    // The pending transcript still arrives; main saves it as a late result.
    case "capture.detach":
      return;
    case "test.target":
      target = command.target;
      return;
    case "test.asrDelay":
      return;
    case "insert":
      setTimeout(
        () => emit({ type: "insert.result", id, method: "accessibility", route: "direct" }),
        10,
      );
      return;
    case "selection.read": {
      const selection = config.selection ?? { outcome: "failed", reason: "failed" };
      setTimeout(
        () =>
          emit(
            selection.outcome === "selected"
              ? { type: "selection.result", id, ...selection, via: selection.via ?? "copy" }
              : { type: "selection.result", id, ...selection },
          ),
        10,
      );
      return;
    }
    case "transform.end":
      return;
    case "apps.list":
      emit({ type: "apps.listed", apps: installedApps });
      return;
    case "icons.render":
      emit({ type: "icons.rendered", id, icons: [] });
      return;
    default:
      emit({ type: "log", level: "error", message: `unknown command ${String(command.type)}` });
  }
}

for (const { at, action } of config.script ?? []) {
  setTimeout(() => act(action), Math.max(0, startedAt + at - Date.now()));
}

const ready = () => emit({ type: "ready", version: config.version ?? 27 });

if (config.control) {
  const path = config.control;
  try {
    unlinkSync(path);
  } catch {}
  const server = createServer((socket) => {
    createInterface({ input: socket }).on("line", (line) => {
      const trimmed = line.trim();
      if (trimmed === "") return;
      if (trimmed.startsWith("{")) {
        const { type, ...fields } = JSON.parse(trimmed);
        if (type === "permissions") Object.assign(permissions, fields);
        emit(type === "permissions" ? { type, ...permissions } : { type, ...fields });
      } else act(trimmed as Action);
    });
  });
  server.unref();
  server.listen(path, ready);
} else {
  ready();
}

createInterface({ input: process.stdin })
  .on("line", (line) => {
    if (line.trim() !== "") handle(JSON.parse(line));
  })
  .on("close", () => process.exit(0));
