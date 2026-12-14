// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import { DEFAULT_SETTINGS, type Snapshot, type SnapshotUpdate } from "../shared/api.ts";
import type { HistoryState } from "../shared/history.ts";
import { EMPTY_INSIGHTS } from "../shared/insights.ts";
import { HubWindow } from "./HubWindow.tsx";
import { fakeMeetingsMain } from "./testing/meetingsFake.ts";
import { sampleMeetings } from "./testing/meetingsFixtures.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const history: HistoryState = { entries: [], retention: "memory", saveFailed: false };
const ada = {
  id: "ada-id",
  name: "Ada Lovelace",
  firstName: "Ada",
  lastName: "Lovelace",
  email: "ada@example.com",
};

const open: Snapshot = {
  microphones: { kind: "loading" },
  microphoneTest: { kind: "off" },
  optionCharacters: {},
  updates: {
    version: "0.0.1",
    installedChannel: "nightly",
    channel: "nightly",
    status: { kind: "idle" },
  },
  session: { kind: "idle" },
  permissions: {
    microphone: "granted",
    accessibility: "granted",
    systemAudio: "granted",
    calendar: "notDetermined",
  },
  speakerModel: "ready",
  loginItem: "off",
  models: {
    asr: { state: "ready" },
    cleanup: { state: "ready" },
    transform: { state: "installed" },
  },
  settings: DEFAULT_SETTINGS,
  systemLanguages: [],
  account: { kind: "signedIn", ...ada },
  access: "open",
  signInGate: true,
  meetingNotices: [],
  restartNotice: null,
};
const locked: Snapshot = { ...open, account: { kind: "signedOut" }, access: "locked" };

let root: Root | null = null;
let first: Snapshot = locked;
let pushSnapshot: ((update: SnapshotUpdate) => void) | null = null;

beforeEach(() => {
  localStorage.clear();
  pushSnapshot = null;
  const replies: Record<string, unknown> = {
    getHistory: history,
    getInsights: EMPTY_INSIGHTS,
    getInstalledApps: [],
    getAppIcons: {},
    getLastTransform: null,
  };
  const api = new Proxy<Record<string, unknown>>(
    {
      getSnapshot: async () => first,
      onSnapshot: (listener: (update: SnapshotUpdate) => void) => {
        pushSnapshot = listener;
        return () => {};
      },
      ...fakeMeetingsMain(sampleMeetings()).api,
    },
    {
      get: (target, name: string) => {
        if (name in target) return target[name];
        if (name.startsWith("on")) return () => () => {};
        return async () => replies[name];
      },
    },
  );
  (window as unknown as { voice: unknown }).voice = api;
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

async function render(snapshot: Snapshot) {
  first = snapshot;
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root?.render(<HubWindow />));
}

const heading = () => document.querySelector("h1")?.textContent;
const hubNavigation = () => document.querySelector('nav[aria-label="Voice"]');

describe("the Voice window", () => {
  test("shows only the sign-in gate while access is locked", async () => {
    await render(locked);

    expect(heading()).toBe("Welcome to Voice");
    expect(hubNavigation()).toBeNull();
    expect(document.title).toBe("Voice – Sign in");
  });

  test("opens the hub once main grants access", async () => {
    document.title = "Voice";
    await render(locked);

    await act(async () => pushSnapshot?.(open));

    expect(hubNavigation()).not.toBeNull();
    expect(heading()).not.toBe("Welcome to Voice");
    expect(document.title).toBe("Voice");
  });

  test("shows the hub when access is open", async () => {
    await render(open);

    expect(hubNavigation()).not.toBeNull();
    expect(document.querySelector("main h1")?.textContent).not.toBe("Welcome to Voice");
  });

  test("a history that cannot be read says so and opens the hub once read again", async () => {
    const voice = (window as unknown as { voice: Record<string, unknown> }).voice;
    voice.getHistory = vi.fn().mockRejectedValueOnce(new Error("io")).mockResolvedValue(history);
    await render(open);

    expect(document.body.textContent).toContain("Could not load your history.");
    expect(hubNavigation()).toBeNull();

    const retry = [...document.querySelectorAll("button")].find(
      (button) => button.textContent === "Try again",
    );
    await act(async () => retry?.click());

    expect(hubNavigation()).not.toBeNull();
    expect(document.body.textContent).not.toContain("Could not load your history.");
  });
});
