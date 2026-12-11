import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import { DEFAULT_SETTINGS, type AccountState, type Access } from "../shared/api.ts";
import { accessFor } from "../shared/access.ts";
import { SIGN_IN_NOTICE_MS, createStartGuard, signInGateEnabled } from "./access.ts";
import { noMeetingFocus } from "./meeting-focus.ts";
import { idle } from "./session.ts";
import { createStore, pillSnapshot, type AppState } from "./store.ts";
import { idleRun } from "./transform-run.ts";
import { fixtureText } from "../shared/testing/ui-text.ts";

const ada = {
  id: "user-1",
  name: "Ada Lovelace",
  firstName: "Ada",
  lastName: "Lovelace",
  email: "ada@example.com",
};

const accessWhenGated: [AccountState, Access][] = [
  [{ kind: "unavailable", reason: fixtureText("No account service") }, "open"],
  [{ kind: "restoring" }, "open"],
  [{ kind: "signedIn", ...ada }, "open"],
  [{ kind: "signedIn", ...ada, deletion: { kind: "confirming" } }, "open"],
  [{ kind: "signingIn", purpose: "deleteAccount", phase: "browser" }, "open"],
  [{ kind: "signingIn", purpose: "deleteAccount", phase: "finishing" }, "open"],
  [{ kind: "signedOut" }, "locked"],
  [{ kind: "signingIn", purpose: "signIn", phase: "browser" }, "locked"],
  [{ kind: "signingIn", purpose: "signIn", phase: "finishing" }, "locked"],
  [
    { kind: "error", reason: "sessionEnded", message: fixtureText("Your session ended.") },
    "locked",
  ],
  [{ kind: "error", reason: "offline", message: fixtureText("You're offline.") }, "locked"],
];

describe("accessFor", () => {
  test.each(accessWhenGated)("with the gate on, %o is %s", (account, access) => {
    expect(accessFor(account, true)).toBe(access);
  });

  test.each(accessWhenGated)("with the gate off, %o is open", (account) => {
    expect(accessFor(account, false)).toBe("open");
  });
});

describe("signInGateEnabled", () => {
  const nightly = { channel: "nightly", updateUrl: "https://updates.example.com" } as const;
  const stable = { channel: "stable", updateUrl: "https://updates.example.com" } as const;

  test.each([
    ["a packaged nightly", true, { development: false, release: nightly, env: {} }],
    ["a packaged stable", true, { development: false, release: stable, env: {} }],
    [
      "a packaged stable with VOICE_SIGN_IN_GATE=1",
      true,
      { development: false, release: stable, env: { VOICE_SIGN_IN_GATE: "1" } },
    ],
    ["a packaged build without a release", false, { development: false, release: null, env: {} }],
    [
      "a packaged build without a release, with VOICE_SIGN_IN_GATE=1",
      false,
      { development: false, release: null, env: { VOICE_SIGN_IN_GATE: "1" } },
    ],
    [
      "a development build with VOICE_SIGN_IN_GATE=1",
      true,
      { development: true, release: null, env: { VOICE_SIGN_IN_GATE: "1" } },
    ],
    ["a development build", false, { development: true, release: null, env: {} }],
    [
      "a development build with VOICE_SIGN_IN_GATE=true",
      false,
      { development: true, release: null, env: { VOICE_SIGN_IN_GATE: "true" } },
    ],
  ] as const)("%s gates sign-in: %s", (_build, gated, options) => {
    expect(signInGateEnabled(options)).toBe(gated);
  });
});

function appState(access: Access): AppState {
  return {
    session: idle,
    transform: idleRun,
    meeting: noMeetingFocus,
    permissions: {
      microphone: "granted",
      accessibility: "granted",
      systemAudio: "notDetermined",
      calendar: "notDetermined",
    },
    speakerModel: "ready",
    loginItem: "off",
    models: { asr: { state: "ready" }, cleanup: { state: "ready" }, transform: { state: "ready" } },
    settings: DEFAULT_SETTINGS,
    systemLanguages: [],
    updates: {
      version: "0.0.1",
      installedChannel: "stable",
      channel: "stable",
      status: { kind: "disabled", reason: fixtureText("Test") },
    },
    microphones: { kind: "loading" },
    microphoneTest: { kind: "off" },
    optionCharacters: {},
    account: access === "open" ? { kind: "signedIn", ...ada } : { kind: "signedOut" },
    access,
    signInGate: true,
    signInNotice: false,
  };
}

describe("createStartGuard", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  test("lets a start through while access is open and shows nothing", () => {
    const store = createStore(appState("open"));
    const refuseWhenLocked = createStartGuard(store);
    expect(refuseWhenLocked()).toBe(false);
    expect(pillSnapshot(store.state).session).toEqual({ kind: "idle" });
  });

  test("refuses a start while access is locked and shows the sign-in notice until it times out", () => {
    const store = createStore(appState("locked"));
    const refuseWhenLocked = createStartGuard(store);
    expect(refuseWhenLocked()).toBe(true);
    expect(pillSnapshot(store.state).session).toEqual({ kind: "signInRequired" });
    vi.advanceTimersByTime(SIGN_IN_NOTICE_MS - 1);
    expect(pillSnapshot(store.state).session).toEqual({ kind: "signInRequired" });
    vi.advanceTimersByTime(1);
    expect(pillSnapshot(store.state).session).toEqual({ kind: "idle" });
  });

  test("a second refused press keeps the notice up for the full time again", () => {
    const store = createStore(appState("locked"));
    const refuseWhenLocked = createStartGuard(store);
    refuseWhenLocked();
    vi.advanceTimersByTime(SIGN_IN_NOTICE_MS - 100);
    refuseWhenLocked();
    vi.advanceTimersByTime(SIGN_IN_NOTICE_MS - 1);
    expect(pillSnapshot(store.state).session).toEqual({ kind: "signInRequired" });
    vi.advanceTimersByTime(1);
    expect(pillSnapshot(store.state).session).toEqual({ kind: "idle" });
  });
});
