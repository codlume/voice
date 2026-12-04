import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import { DEFAULT_SETTINGS, type AccountState, type Access } from "../shared/api.ts";
import { SIGN_IN_NOTICE_MS, accessFor, createStartGuard, signInGateEnabled } from "./access.ts";
import { noMeetingFocus } from "./meeting-focus.ts";
import { idle } from "./session.ts";
import { createStore, pillSnapshot, type AppState } from "./store.ts";
import { idleRun } from "./transform-run.ts";

const ada = {
  id: "user-1",
  name: "Ada Lovelace",
  firstName: "Ada",
  lastName: "Lovelace",
  email: "ada@example.com",
};

const accessWhenGated: [AccountState, Access][] = [
  [{ kind: "unavailable", reason: "No account service" }, "open"],
  [{ kind: "restoring" }, "open"],
  [{ kind: "signedIn", ...ada }, "open"],
  [{ kind: "signedIn", ...ada, deletion: { kind: "confirming" } }, "open"],
  [{ kind: "signingIn", purpose: "deleteAccount", phase: "browser" }, "open"],
  [{ kind: "signingIn", purpose: "deleteAccount", phase: "finishing" }, "open"],
  [{ kind: "signedOut" }, "locked"],
  [{ kind: "signingIn", purpose: "signIn", phase: "browser" }, "locked"],
  [{ kind: "signingIn", purpose: "signIn", phase: "finishing" }, "locked"],
  [{ kind: "error", message: "Your session ended." }, "locked"],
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
  test("only a development build with VOICE_SIGN_IN_GATE=1 turns the gate on", () => {
    expect(signInGateEnabled({ development: true, env: { VOICE_SIGN_IN_GATE: "1" } })).toBe(true);
    expect(signInGateEnabled({ development: true, env: {} })).toBe(false);
    expect(signInGateEnabled({ development: true, env: { VOICE_SIGN_IN_GATE: "true" } })).toBe(
      false,
    );
    expect(signInGateEnabled({ development: false, env: { VOICE_SIGN_IN_GATE: "1" } })).toBe(false);
  });
});

function appState(access: Access): AppState {
  return {
    session: idle,
    transform: idleRun,
    meeting: noMeetingFocus,
    permissions: { microphone: "granted", accessibility: "granted", systemAudio: "notDetermined" },
    speakerModel: "ready",
    loginItem: "off",
    models: { asr: { state: "ready" }, cleanup: { state: "ready" }, transform: { state: "ready" } },
    settings: DEFAULT_SETTINGS,
    systemLanguages: [],
    updates: {
      version: "0.0.1",
      installedChannel: "stable",
      channel: "stable",
      status: { kind: "disabled", reason: "Test" },
    },
    microphones: { kind: "loading" },
    microphoneTest: { kind: "off" },
    optionCharacters: {},
    account: access === "open" ? { kind: "signedIn", ...ada } : { kind: "signedOut" },
    access,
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
