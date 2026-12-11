import { ChildProcess, spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { PassThrough } from "node:stream";

import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { describe, expect, test, vi } from "vite-plus/test";

import { dictationLanguages } from "../shared/dictation-language.ts";
import type { TransformId } from "../shared/transforms.ts";
import { startHelper } from "./helper.ts";
import { READ_TIMEOUT_MS } from "./transform-run.ts";
import {
  decodeTarget,
  HELPER_PROTOCOL_VERSION,
  parseHelperEvent,
  type HelperCommand,
  type HelperEvent,
} from "./protocol.ts";
import { INSERT_TIMEOUT_MS } from "./session.ts";

vi.mock("node:child_process", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:child_process")>()),
  spawn: vi.fn(),
}));

const line = (value: unknown) => JSON.stringify(value);

describe("parseHelperEvent", () => {
  test("accepts every event variant with exactly the typed fields", () => {
    const transcript = {
      type: "transcript",
      id: "a",
      text: "hi",
      audioMs: 1200,
      asrMs: 300,
      speechMs: 900,
      relayMs: null,
    };
    const events = [
      { type: "ready", version: 18 },
      { type: "hotkey", action: "down", uptimeMs: 1234.5 },
      { type: "hotkey", action: "up", uptimeMs: 2345.5 },
      { type: "hotkey", action: "chord", uptimeMs: 1 },
      { type: "hotkey", action: "cancel", uptimeMs: 1 },
      { type: "hotkey", action: "toggle", uptimeMs: 1 },
      { type: "transform", transformId: "polish" },
      { type: "meeting.shortcut" },
      { type: "selection.result", id: "r", outcome: "selected", text: "hi", via: "accessibility" },
      { type: "selection.result", id: "r", outcome: "selected", text: "hi", via: "copy" },
      { type: "selection.result", id: "r", outcome: "failed", reason: "noSelection" },
      { type: "selection.result", id: "r", outcome: "failed", reason: "keysHeld" },
      { type: "capture.started", id: "a", startMs: 42, relayMs: null, asrState: null },
      { type: "capture.started", id: "a", startMs: 42, relayMs: 3.25, asrState: null },
      { type: "capture.level", id: "a", level: 0.5 },
      { type: "capture.failed", id: "a", reason: "permission", message: "denied" },
      { type: "capture.cancelled", id: "a" },
      { type: "capture.stopped", id: "a", reason: "deviceChanged" },
      { type: "capture.stopped", id: "a", reason: "maxDuration" },
      { type: "microphone.test.started", id: "t" },
      { type: "microphone.test.level", id: "t", level: 0.3 },
      { type: "microphone.test.ended", id: "t" },
      { type: "microphone.test.failed", id: "t", reason: "permission" },
      { type: "microphone.test.failed", id: "t", reason: "device" },
      { type: "microphone.test.failed", id: "t", reason: "busy" },
      { type: "microphone.test.failed", id: "t", reason: "unknown" },
      { ...transcript, target: { bundleId: "com.google.chrome", host: "mail.google.com" } },
      { ...transcript, target: { bundleId: "com.apple.mobilesms", host: null } },
      { ...transcript, text: "", audioMs: 40, asrMs: 0, speechMs: null, target: null },
      { type: "transcript.failed", id: "a", reason: "asrUnavailable", message: "no model" },
      { type: "insert.result", id: "a", method: "accessibility", route: "direct" },
      { type: "insert.result", id: "a", method: "accessibility", route: "late" },
      {
        type: "insert.result",
        id: "a",
        method: "paste",
        route: "pasteOnlyApp",
        clipboardSaveMs: 1.5,
      },
      { type: "insert.result", id: "a", method: "none", reason: "focusChanged" },
      { type: "insert.result", id: "a", method: "none", reason: "selectionChanged" },
      { type: "insert.result", id: "a", method: "none", reason: "unconfirmed" },
      {
        type: "permissions",
        microphone: "granted",
        accessibility: "denied",
        systemAudio: "notDetermined",
        calendar: "unavailable",
      },
      { type: "asr.status", state: "ready", message: null },
      { type: "log", level: "info", message: "hello" },
      {
        type: "apps.listed",
        apps: [
          {
            bundleId: "com.apple.mail",
            name: "Mail",
            path: "/System/Applications/Mail.app",
            modifiedMs: 1760000000123,
            browser: false,
          },
          {
            bundleId: "com.google.Chrome",
            name: "Google Chrome",
            path: "/Applications/Google Chrome.app",
            modifiedMs: 1,
            browser: true,
          },
        ],
      },
      {
        type: "icons.rendered",
        id: "7",
        icons: [{ path: "/Applications/Slack.app", png: "iVBORw0KGgo=" }],
      },
    ];
    for (const event of events) expect(parseHelperEvent(line(event))).toEqual(event);
  });

  test("keeps every paste route the helper reports", () => {
    const routes = [
      "html",
      "pasteOnlyApp",
      "unchanged",
      "noElement",
      "writeFailed",
      "notKeyFocus",
      "forced",
      "someFutureRoute",
    ];
    const parsed = routes.map((route) =>
      parseHelperEvent(
        line({ type: "insert.result", id: "a", method: "paste", route, clipboardSaveMs: null }),
      ),
    );
    expect(parsed).toMatchObject([
      ...routes.slice(0, -1).map((route) => ({ method: "paste", route })),
      { method: "paste", route: null },
    ]);
  });

  test.each([
    {
      name: "drops unknown fields and fills optional paste fields",
      input: { type: "insert.result", id: "a", method: "paste", extra: 1 },
      parsed: {
        type: "insert.result",
        id: "a",
        method: "paste",
        route: null,
        clipboardSaveMs: null,
      },
    },
    {
      name: "keeps the message of a failed ASR status",
      input: { type: "asr.status", state: "failed", message: "boom" },
      parsed: { type: "asr.status", state: "failed", message: "boom" },
    },
    {
      name: "accepts method none without a reason, as the spec marks reason optional",
      input: { type: "insert.result", id: "a", method: "none" },
      parsed: { type: "insert.result", id: "a", method: "none", reason: null },
    },
    {
      name: "maps an unknown capture failure reason to unknown",
      input: { type: "capture.failed", id: "a", reason: "novel", message: "m" },
      parsed: { type: "capture.failed", id: "a", reason: "unknown", message: "m" },
    },
    {
      name: "maps a missing capture failure reason to unknown",
      input: { type: "capture.failed", id: "a", message: "m" },
      parsed: { type: "capture.failed", id: "a", reason: "unknown", message: "m" },
    },
    {
      name: "maps an unknown transcript failure reason to unknown",
      input: { type: "transcript.failed", id: "a", reason: "novel", message: "m" },
      parsed: { type: "transcript.failed", id: "a", reason: "unknown", message: "m" },
    },
    {
      name: "maps a missing transcript failure reason to unknown",
      input: { type: "transcript.failed", id: "a", message: "m" },
      parsed: { type: "transcript.failed", id: "a", reason: "unknown", message: "m" },
    },
    {
      name: "accepts a busy capture failure, which the helper reports while it still holds a capture",
      input: { type: "capture.failed", id: "a", reason: "busy", message: "still capturing" },
      parsed: { type: "capture.failed", id: "a", reason: "busy", message: "still capturing" },
    },
    {
      name: "clamps a capture level above 1",
      input: { type: "capture.level", id: "a", level: 3 },
      parsed: { type: "capture.level", id: "a", level: 1 },
    },
    {
      name: "clamps a capture level below 0",
      input: { type: "capture.level", id: "a", level: -3 },
      parsed: { type: "capture.level", id: "a", level: 0 },
    },
    {
      name: "clamps a microphone test level above 1",
      input: { type: "microphone.test.level", id: "t", level: 2 },
      parsed: { type: "microphone.test.level", id: "t", level: 1 },
    },
  ])("$name", ({ input, parsed }) => {
    expect(parseHelperEvent(line(input))).toEqual(parsed);
  });

  test.each([undefined, null, 42, {}, [], "unknown"])(
    "normalizes an unsupported insertion reason %j to null",
    (reason) => {
      expect(
        parseHelperEvent(line({ type: "insert.result", id: "a", method: "none", reason })),
      ).toEqual({
        type: "insert.result",
        id: "a",
        method: "none",
        reason: null,
      });
    },
  );

  test.each([undefined, null, 42, {}, []])(
    "normalizes a missing or invalid ASR message %j to null",
    (message) => {
      expect(parseHelperEvent(line({ type: "asr.status", state: "ready", message }))).toEqual({
        type: "asr.status",
        state: "ready",
        message: null,
      });
    },
  );

  test.each([undefined, "900", {}])(
    "keeps a transcript whose speech span %j is missing or invalid, with a null span",
    (speechMs) => {
      expect(
        parseHelperEvent(
          line({ type: "transcript", id: "a", text: "hi", audioMs: 1200, asrMs: 300, speechMs }),
        ),
      ).toEqual({
        type: "transcript",
        id: "a",
        text: "hi",
        audioMs: 1200,
        asrMs: 300,
        speechMs: null,
        relayMs: null,
        target: null,
      });
    },
  );

  test.each([
    [{ bundleId: " com.google.Chrome ", host: "Mail.Google.com" }, "mail.google.com"],
    [{ bundleId: "com.google.Chrome", host: "127.0.0.1" }, null],
    [{ bundleId: "com.google.Chrome", host: "not a host" }, null],
    [{ bundleId: "com.google.Chrome", host: 7 }, null],
  ])("decodes the target %j to a lowercase bundle id and the host %j", (target, host) => {
    expect(
      parseHelperEvent(
        line({ type: "transcript", id: "a", text: "hi", audioMs: 1, asrMs: 1, target }),
      ),
    ).toMatchObject({ target: { bundleId: "com.google.chrome", host } });
  });

  test.each([
    undefined,
    "x",
    42,
    [],
    {},
    { bundleId: 1, host: null },
    { bundleId: "a" },
    { bundleId: null, host: null },
    { bundleId: null, host: "mail.google.com" },
    { bundleId: "com.apple/mail", host: null },
    { bundleId: "com.google.Chrome" },
  ])("keeps a transcript whose target %j is missing or invalid, with a null target", (target) => {
    expect(
      parseHelperEvent(
        line({ type: "transcript", id: "a", text: "hi", audioMs: 1, asrMs: 1, target }),
      ),
    ).toEqual({
      type: "transcript",
      id: "a",
      text: "hi",
      audioMs: 1,
      asrMs: 1,
      speechMs: null,
      relayMs: null,
      target: null,
    });
  });

  test("keeps the rest of an app list when one entry is malformed", () => {
    const mail = {
      bundleId: "com.apple.mail",
      name: "Mail",
      path: "/System/Applications/Mail.app",
      modifiedMs: 1,
      browser: false,
    };
    const slack = {
      bundleId: "com.tinyspeck.slackmacgap",
      name: "Slack",
      path: "/Applications/Slack.app",
      modifiedMs: 1,
      browser: false,
    };
    const apps = [
      mail,
      {
        bundleId: 7,
        name: "Seven",
        path: "/Applications/Seven.app",
        modifiedMs: 1,
        browser: false,
      },
      {
        bundleId: "a.c",
        name: "C",
        path: "/Applications/C.app",
        modifiedMs: "new",
        browser: false,
      },
      { bundleId: "a.d", name: "D", path: "/Applications/D.app", modifiedMs: 1, browser: "yes" },
      { bundleId: "a.b", name: "B" },
      null,
      slack,
    ];
    expect(parseHelperEvent(line({ type: "apps.listed", apps }))).toEqual({
      type: "apps.listed",
      apps: [mail, slack],
    });
  });

  test("keeps the rest of the icons when one entry is malformed", () => {
    const slack = { path: "/Applications/Slack.app", png: "iVBORw0KGgo=" };
    expect(
      parseHelperEvent(
        line({
          type: "icons.rendered",
          id: "7",
          icons: [{ path: "/Applications/Mail.app" }, slack, { path: 3, png: "x" }],
        }),
      ),
    ).toEqual({ type: "icons.rendered", id: "7", icons: [slack] });
  });

  test.each([
    '{"type":"ready","version":1e400}',
    '{"type":"capture.started","id":"a","startMs":1e400}',
    '{"type":"capture.level","id":"a","level":-1e400}',
    '{"type":"transcript","id":"a","text":"hi","audioMs":1e400,"asrMs":1}',
    '{"type":"transcript","id":"a","text":"hi","audioMs":1,"asrMs":1e400}',
  ])("rejects non-finite numbers in valid JSON %s", (input) => {
    expect(parseHelperEvent(input)).toBeNull();
  });

  test.each([
    ["not json", "{nope"],
    ["an array", "[1]"],
    ["an unknown type", line({ type: "capture.exploded", id: "a" })],
    ["a missing id", line({ type: "capture.started", startMs: 1 })],
    ["a test failure without a reason", line({ type: "microphone.test.failed", id: "t" })],
    [
      "a test failure with a reason main does not know",
      line({ type: "microphone.test.failed", id: "t", reason: "exploded" }),
    ],
    ["a wrong field type", line({ type: "transcript", id: "a", text: 5, audioMs: 1, asrMs: 1 })],
    ["an unknown enum value", line({ type: "hotkey", action: "sideways" })],
    ["a NaN number", '{"type":"capture.level","id":"a","level":NaN}'],
    ["an app list that is not a list", line({ type: "apps.listed", apps: "Mail" })],
    ["icons without their request id", line({ type: "icons.rendered", icons: [] })],
    [
      "a meeting answer whose start is not a whole number",
      line({ type: "meeting.failed", id: "m1", start: 1.5, message: "busy" }),
    ],
    [
      "an unknown permission state",
      line({
        type: "permissions",
        microphone: "maybe",
        accessibility: "granted",
        systemAudio: "notDetermined",
        calendar: "granted",
      }),
    ],
  ])("rejects %s", (_name, input) => {
    expect(parseHelperEvent(input)).toBeNull();
  });
});

describe("microphone catalog", () => {
  test.each([
    {
      type: "microphones.changed",
      devices: [{ uid: "usb", name: "USB Microphone" }],
      defaultUid: "usb",
    },
    { type: "microphones.changed", devices: [], defaultUid: null },
    { type: "microphones.unavailable", message: "Unavailable" },
  ])("decodes %j", (event) => {
    expect(parseHelperEvent(line(event))).toEqual(event);
  });

  test.each([
    { devices: [{}], defaultUid: null },
    { devices: [{ uid: "", name: "USB" }], defaultUid: null },
    { devices: [], defaultUid: 4 },
    { devices: [] },
  ])("rejects a malformed catalog %j", (fields) =>
    expect(parseHelperEvent(JSON.stringify({ type: "microphones.changed", ...fields }))).toBeNull(),
  );
});

const WireSchema = Schema.Record(Schema.String, Schema.Unknown);
const WireCaseSchema = Schema.Struct({ name: Schema.String, wire: WireSchema });
const RequiredCaseSchema = Schema.Struct({
  ...WireCaseSchema.fields,
  required: Schema.Array(Schema.String),
});
const ParsedCaseSchema = Schema.Struct({ ...WireCaseSchema.fields, parsed: Schema.Unknown });
const InvalidCaseSchema = Schema.Struct({ name: Schema.String, line: Schema.String });
const CorpusSchema = Schema.Struct({
  protocolVersion: Schema.Int,
  selectionReadMaxMs: Schema.Finite,
  insertMaxMs: Schema.Finite,
  languages: Schema.Array(Schema.String),
  versions: Schema.Array(Schema.Struct({ version: Schema.Int, compatible: Schema.Boolean })),
  commands: Schema.Array(RequiredCaseSchema),
  nativeCommands: Schema.Array(RequiredCaseSchema),
  optionalCommands: Schema.Array(WireCaseSchema),
  invalidCommands: Schema.Array(InvalidCaseSchema),
  events: Schema.Array(Schema.Struct({ ...RequiredCaseSchema.fields, parsed: Schema.Unknown })),
  normalizedEvents: Schema.Array(ParsedCaseSchema),
  invalidEvents: Schema.Array(InvalidCaseSchema),
});
const rawCorpus: unknown = JSON.parse(
  readFileSync(new URL("../../../../test-fixtures/helper-protocol.json", import.meta.url), "utf8"),
);
const corpus = Schema.decodeUnknownSync(CorpusSchema)(rawCorpus);
const decodeWire = Schema.decodeUnknownSync(Schema.fromJsonString(WireSchema));

const microphone = { uid: "usb", name: "Synthetic USB" };
const captureStart: Extract<HelperCommand, { type: "capture.start" }> = {
  type: "capture.start",
  id: "s1",
  language: "en",
  outputVolumeScale: null,
  microphone: null,
  detectHost: true,
  hotkeyUptimeMs: 1234.5,
};
const hotkeyConfigure: Extract<HelperCommand, { type: "hotkey.configure" }> = {
  type: "hotkey.configure",
  key: "fn",
  toggleKey: null,
  transforms: [],
  meeting: null,
};
const insertCommand: Extract<HelperCommand, { type: "insert" }> = {
  type: "insert",
  id: "s1",
  text: "Zażółć /tmp/synthetic\nAda 42",
  html: null,
  keepOnClipboard: false,
};
const commandCases = {
  "hotkey.configure": hotkeyConfigure,
  "hotkey.configure.toggle": { ...hotkeyConfigure, key: "rightOption", toggleKey: "rightCommand" },
  "hotkey.configure.transforms": {
    ...hotkeyConfigure,
    key: "rightOption",
    transforms: [
      { id: "polish" as TransformId, keycode: 18, modifiers: ["option"] },
      { id: "c1" as TransformId, keycode: 40, modifiers: ["control", "option", "command"] },
    ],
  },
  "hotkey.configure.meeting": {
    ...hotkeyConfigure,
    meeting: { keycode: 46, modifiers: ["option"] },
  },
  "microphone.configure": { type: "microphone.configure", microphone },
  "microphone.configure.default": { type: "microphone.configure", microphone: null },
  "capture.start": captureStart,
  "capture.start.pinned": {
    ...captureStart,
    language: "pl",
    outputVolumeScale: 0.3,
    microphone,
    detectHost: false,
    hotkeyUptimeMs: undefined,
  },
  "capture.start.muted": { ...captureStart, outputVolumeScale: 0, hotkeyUptimeMs: undefined },
  "capture.stop": { type: "capture.stop", id: "s1", hotkeyUptimeMs: 2345.5 },
  "capture.cancel": { type: "capture.cancel", id: "s1" },
  "capture.detach": { type: "capture.detach", id: "s1" },
  "microphone.test.start": { type: "microphone.test.start", id: "t1", microphone: null },
  "microphone.test.start.pinned": { type: "microphone.test.start", id: "t1", microphone },
  "microphone.test.stop": { type: "microphone.test.stop", id: "t1" },
  insert: insertCommand,
  "insert.keepOnClipboard": { ...insertCommand, text: "Ada 42", keepOnClipboard: true },
  "insert.html": { ...insertCommand, text: "Hi Ada", html: "Hi <strong>Ada</strong>" },
  "selection.read": { type: "selection.read", id: "r1" },
  "transform.end": { type: "transform.end", id: "r1" },
  "permissions.check": { type: "permissions.check" },
  "permissions.request": { type: "permissions.request", kind: "accessibility" },
  "permissions.request.microphone": { type: "permissions.request", kind: "microphone" },
  "asr.prepare": { type: "asr.prepare", download: true },
  "asr.prepare.cached": { type: "asr.prepare", download: false },
  "asr.remove": { type: "asr.remove" },
  "test.target": {
    type: "test.target",
    target: Option.getOrThrow(
      decodeTarget({ bundleId: "com.apple.safari", host: "mail.example.com" }),
    ),
  },
  "test.target.app": {
    type: "test.target",
    target: Option.getOrThrow(decodeTarget({ bundleId: "com.apple.textedit", host: null })),
  },
  "test.target.clear": { type: "test.target", target: null },
  "test.asrDelay": { type: "test.asrDelay", ms: 5000 },
  "apps.list": { type: "apps.list" },
  "icons.render": { type: "icons.render", id: "icons-1", paths: ["/Applications/Synthetic.app"] },
  "icons.render.empty": { type: "icons.render", id: "icons-1", paths: [] },
  "permissions.request.systemAudio": { type: "permissions.request", kind: "systemAudio" },
  "meeting.start": {
    type: "meeting.start",
    id: "m1",
    start: 1,
    dir: "/tmp/synthetic/meetings/m1",
    baseMs: 0,
    fromMs: { mic: 1250.5, system: 0 },
    language: "pl",
    microphone: null,
  },
  "meeting.start.pinned": {
    type: "meeting.start",
    id: "m1",
    start: 2,
    dir: "/tmp/synthetic/meetings/m1",
    baseMs: 600_000,
    fromMs: { mic: 600_000, system: 600_000 },
    language: "auto",
    microphone,
  },
  "meeting.stop": { type: "meeting.stop", id: "m1" },
  "meeting.cancel": { type: "meeting.cancel", id: "m1" },
  "meeting.transcribe": {
    type: "meeting.transcribe",
    id: "m1",
    dir: "/tmp/synthetic/meetings/m1",
    baseMs: 0,
    fromMs: { mic: 1250.5, system: 0 },
    language: "en",
  },
  "meeting.finalize": {
    type: "meeting.finalize",
    id: "m1",
    dir: "/tmp/synthetic/meetings/m1",
    baseMs: 600_000,
    language: "pl",
  },
  "meeting.models.download": { type: "meeting.models.download" },
  "permissions.request.calendar": { type: "permissions.request", kind: "calendar" },
  "calendar.attendees": {
    type: "calendar.attendees",
    id: "m1",
    startedAt: 1_793_520_000_000,
    endedAt: 1_793_521_800_500,
  },
} satisfies Record<HelperCommand["type"], HelperCommand> & Record<string, HelperCommand>;

const eventTypes = {
  "microphones.changed": true,
  "microphones.unavailable": true,
  "keyboard.changed": true,
  ready: true,
  hotkey: true,
  transform: true,
  "meeting.shortcut": true,
  "selection.result": true,
  "capture.started": true,
  "capture.level": true,
  "capture.failed": true,
  "capture.cancelled": true,
  "capture.stopped": true,
  "microphone.test.started": true,
  "microphone.test.level": true,
  "microphone.test.ended": true,
  "microphone.test.failed": true,
  transcript: true,
  "transcript.failed": true,
  "insert.result": true,
  permissions: true,
  "asr.status": true,
  log: true,
  "apps.listed": true,
  "icons.rendered": true,
  "meeting.started": true,
  "meeting.failed": true,
  "meeting.segment": true,
  "meeting.drained": true,
  "meeting.lost": true,
  "meeting.partial": true,
  "meeting.finalized": true,
  "meeting.finalizeFailed": true,
  "meeting.models.status": true,
  "calendar.attendees": true,
} satisfies Record<HelperEvent["type"], true>;

function startContractHelper(configure: () => HelperCommand[] = () => []) {
  const stdin = new PassThrough();
  const stdout = new PassThrough();
  const stderr = new PassThrough();
  const child = Object.assign(new ChildProcess(), { stdin, stdout, stderr });
  const lines: string[] = [];
  const events: HelperEvent[] = [];
  stdin.on("data", (chunk: Buffer) => lines.push(chunk.toString("utf8")));
  stdin.once("finish", () => {
    Object.defineProperty(child, "exitCode", { value: 0 });
    stdout.end();
    stderr.end();
    child.emit("close", 0, null);
  });
  vi.mocked(spawn).mockReturnValue(child);
  const helper = startHelper({
    binary: "synthetic-helper",
    modelsDir: "/synthetic/models",
    stateDir: "/synthetic/state",
    env: {},
    configure,
    onEvent: (event) => events.push(event),
    onExit: () => {},
    log: () => {},
  });
  return { helper, stdout, lines, events };
}

describe("shared helper protocol corpus", () => {
  test("main waits for a selection read longer than the helper can take to answer", () => {
    expect(READ_TIMEOUT_MS).toBeGreaterThan(corpus.selectionReadMaxMs);
  });

  test("main waits for an insert longer than the helper can take to answer", () => {
    expect(INSERT_TIMEOUT_MS).toBeGreaterThan(corpus.insertMaxMs);
  });

  test("covers every command, event and language without duplicate cases", () => {
    expect(corpus.protocolVersion).toBe(HELPER_PROTOCOL_VERSION);
    expect(corpus.languages.toSorted()).toEqual(dictationLanguages.toSorted());
    expect(corpus.commands.map(({ name }) => name).toSorted()).toEqual(
      Object.keys(commandCases).toSorted(),
    );
    expect(new Set(corpus.events.map(({ wire }) => wire.type))).toEqual(
      new Set(Object.keys(eventTypes)),
    );
    for (const cases of [
      corpus.commands,
      corpus.nativeCommands,
      corpus.events,
      corpus.normalizedEvents,
      corpus.invalidCommands,
      corpus.invalidEvents,
      corpus.optionalCommands,
    ]) {
      expect(new Set(cases.map(({ name }) => name)).size).toBe(cases.length);
    }
  });

  test("sends concrete typed commands through the real helper transport", async () => {
    const h = startContractHelper();
    const entries = Object.entries(commandCases);
    try {
      for (const [, command] of entries) h.helper.send(command);
      expect(h.lines).toHaveLength(entries.length);
      const emitted = new Map<string, unknown>();
      entries.forEach(([name], index) => {
        const sent = h.lines[index] ?? "";
        expect(sent.endsWith("\n")).toBe(true);
        expect(sent.trimEnd()).not.toContain("\n");
        emitted.set(name, decodeWire(sent));
      });
      for (const { name, wire } of corpus.commands) expect(emitted.get(name), name).toEqual(wire);
    } finally {
      await h.helper.stop();
    }
  });

  test("sends every supported language with the shared capture shape", async () => {
    const expected = corpus.commands.find(({ name }) => name === "capture.start");
    expect(expected).toBeDefined();
    const h = startContractHelper();
    try {
      dictationLanguages.forEach((value) => h.helper.send({ ...captureStart, language: value }));
      expect(h.lines).toHaveLength(corpus.languages.length);
      dictationLanguages.forEach((value, index) => {
        expect(decodeWire(h.lines[index] ?? "")).toEqual({ ...expected?.wire, language: value });
      });
    } finally {
      await h.helper.stop();
    }
  });

  test("sends a non-ASCII insert with its exact code points, decomposed text included", async () => {
    const composed = "Zażółć gęślą jaźń · Grüße · ¿Mañana? · Привет".normalize("NFC");
    const decomposed = composed.normalize("NFD");
    expect(decomposed).not.toBe(composed);
    const h = startContractHelper();
    try {
      const inserts = [composed, decomposed].map((text) => ({
        type: "insert" as const,
        id: "s1",
        text,
        html: `<p>${text}</p>`,
        keepOnClipboard: false,
      }));
      for (const insert of inserts) h.helper.send(insert);
      expect(h.lines.map((sent) => decodeWire(sent))).toEqual(inserts);
    } finally {
      await h.helper.stop();
    }
  });

  test.each(corpus.versions)(
    "only accepts ready version $version when compatible=$compatible",
    async ({ version, compatible }) => {
      const configure = vi.fn((): HelperCommand[] => []);
      const h = startContractHelper(configure);
      try {
        h.stdout.write(`${JSON.stringify({ type: "ready", version })}\n`);
        expect(configure).toHaveBeenCalledTimes(compatible ? 1 : 0);
        expect(h.events).toEqual(compatible ? [{ type: "ready", version }] : []);
      } finally {
        await h.helper.stop();
      }
    },
  );

  test.each(corpus.events)("parses the Swift serialization for $name", ({ wire, parsed }) => {
    expect(parseHelperEvent(line(wire))).toEqual(parsed);
  });

  test.each(corpus.events)(
    "rejects missing and mistyped required fields for $name",
    ({ name, wire, required }) => {
      expect(required).toContain("type");
      for (const field of required) {
        expect(Object.hasOwn(wire, field), `${name}.${field}`).toBe(true);
        const missing = { ...wire };
        delete missing[field];
        expect(parseHelperEvent(line(missing)), `${name} without ${field}`).toBeNull();
        expect(
          parseHelperEvent(line({ ...wire, [field]: { invalid: true } })),
          `${name} with mistyped ${field}`,
        ).toBeNull();
      }
    },
  );

  test.each(corpus.normalizedEvents)("normalizes optional data for $name", ({ wire, parsed }) => {
    expect(parseHelperEvent(line(wire))).toEqual(parsed);
  });

  test.each(corpus.invalidEvents)("rejects invalid event $name", ({ line: input }) => {
    expect(parseHelperEvent(input)).toBeNull();
  });
});
