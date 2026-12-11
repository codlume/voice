import { describe, expect, test } from "vite-plus/test";

import {
  applySnapshotUpdate,
  Channel,
  DEFAULT_SETTINGS,
  type Snapshot,
  type SnapshotUpdate,
} from "../shared/api.ts";
import type { Meeting, MeetingId } from "../shared/meetings.ts";
import { follow, noMeetingFocus } from "./meeting-focus.ts";
import { publish } from "./publish.ts";
import { createStore, toSnapshot, type AppState } from "./store.ts";
import { idleRun } from "./transform-run.ts";

const identity = {
  id: "user-1",
  name: "Ada Lovelace",
  firstName: "Ada",
  lastName: "Lovelace",
  email: "ada@example.com",
};

function fakeWindow() {
  const sent: { channel: string; value: unknown }[] = [];
  return {
    sent,
    isDestroyed: () => false,
    webContents: { send: (channel: string, value: unknown) => sent.push({ channel, value }) },
  };
}

function initialState(): AppState {
  return {
    updates: {
      version: "0.0.1",
      installedChannel: "stable",
      channel: "stable",
      status: { kind: "idle" },
    },
    session: { phase: "idle" },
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
    models: {
      asr: { state: "ready" },
      cleanup: { state: "ready" },
      transform: { state: "missing" },
    },
    settings: DEFAULT_SETTINGS,
    systemLanguages: [],
    microphones: { kind: "loading" },
    microphoneTest: { kind: "off" },
    optionCharacters: {},
    account: { kind: "signedIn", ...identity },
    access: "open",
    signInGate: false,
    signInNotice: false,
  };
}

function harness() {
  const store = createStore(initialState());
  const hub = fakeWindow();
  const pill = fakeWindow();
  store.subscribe((state, previous) => publish({ hub, pill }, state, previous));
  const update = (change: Partial<AppState>) => store.update((s) => ({ ...s, ...change }));
  return { hub, pill, update };
}

describe("publish", () => {
  test("the pill gets the session and its one setting, never the account", () => {
    const { hub, pill, update } = harness();
    update({ session: { phase: "recording", id: "s1", mode: "hold", pressedAt: 0 } });
    update({
      session: { phase: "done", id: "s1", outcome: { kind: "inserted", method: "paste" } },
    });

    expect(pill.sent.every(({ channel }) => channel === Channel.pillSnapshot)).toBe(true);
    expect(pill.sent.map(({ value }) => value)).toEqual([
      {
        session: { kind: "listening" },
        alwaysShowPill: DEFAULT_SETTINGS.alwaysShowPill,
        meeting: null,
        lang: "en",
      },
      {
        session: { kind: "done", outcome: { kind: "inserted", method: "paste" } },
        alwaysShowPill: DEFAULT_SETTINGS.alwaysShowPill,
        meeting: null,
        lang: "en",
      },
    ]);
    const sentToPill = JSON.stringify(pill.sent);
    for (const secret of [identity.email, identity.name]) {
      expect(sentToPill).not.toContain(secret);
    }
    expect(hub.sent.at(-1)?.value).toMatchObject({ account: identity });
  });

  test("the pill declares the UI locale", () => {
    const { pill, update } = harness();
    update({ systemLanguages: ["pl-PL", "en-GB"] });
    expect(pill.sent.at(-1)?.value).toMatchObject({ lang: "pl-PL" });
    update({ settings: { ...DEFAULT_SETTINGS, uiLanguage: "en" } });
    expect(pill.sent.at(-1)?.value).toMatchObject({ lang: "en-GB" });
  });

  test("the pill hears only changes to what it renders", () => {
    const { hub, pill, update } = harness();
    update({ loginItem: "on" });
    update({ account: { kind: "signedOut" } });
    update({
      models: {
        asr: { state: "ready" },
        cleanup: { state: "downloading", progress: 0.5 },
        transform: { state: "missing" },
      },
    });

    expect(pill.sent).toEqual([]);
    expect(hub.sent).toHaveLength(3);

    update({ settings: { ...DEFAULT_SETTINGS, alwaysShowPill: !DEFAULT_SETTINGS.alwaysShowPill } });
    expect(pill.sent.map(({ value }) => value)).toEqual([
      {
        session: { kind: "idle" },
        alwaysShowPill: !DEFAULT_SETTINGS.alwaysShowPill,
        meeting: null,
        lang: "en",
      },
    ]);
  });

  test("the pill gets the meeting's status and clock, never its notes or transcript", () => {
    const { pill, update } = harness();
    const meeting: Meeting = {
      id: "00000000-0000-4000-8000-000000000001" as MeetingId,
      title: "Pricing review",
      createdAt: 0,
      spans: [{ startedAt: 0, endedAt: 60_000 }],
      status: { kind: "recording", since: 90_000 },
      folderIds: [],
      notes: "Ask about the discount",
      summary: { kind: "none" },
      speakers: [],
      attendees: null,
      finalPassFailed: null,
      audio: { kind: "present" },
      transcriptRevision: 0,
    };
    update({ meeting: follow(noMeetingFocus, [meeting]) });
    update({ meeting: follow(noMeetingFocus, [{ ...meeting, notes: "Ask about the deadline" }]) });

    expect(pill.sent.map(({ value }) => value)).toEqual([
      {
        session: { kind: "idle" },
        alwaysShowPill: DEFAULT_SETTINGS.alwaysShowPill,
        meeting: { status: { kind: "recording", since: 90_000 }, closedMs: 60_000, prompt: null },
        lang: "en",
      },
    ]);
    expect(JSON.stringify(pill.sent)).not.toContain("Pricing review");
  });
});

const dictionary = Array.from({ length: 1000 }, (_, i) => ({
  id: `entry-${i}`,
  phrase: `Phrase ${i}`,
  replacement: i % 2 === 0 ? `Replacement ${i}` : null,
}));

// A hub window hydrates from getSnapshot when it opens, then folds every pushed update.
function hubHarness() {
  const store = createStore({
    ...initialState(),
    settings: { ...DEFAULT_SETTINGS, dictionary },
  });
  const pill = fakeWindow();
  let hub: (ReturnType<typeof fakeWindow> & { hydrated: Snapshot }) | undefined;
  store.subscribe((state, previous) => publish({ hub, pill }, state, previous));
  const updates = () => (hub?.sent ?? []).map(({ value }) => value as SnapshotUpdate);
  return {
    store,
    updates,
    rendered: () =>
      updates().reduce<Snapshot | null>(applySnapshotUpdate, hub ? hub.hydrated : null),
    open: () => (hub = { ...fakeWindow(), hydrated: toSnapshot(store.state) }),
    close: () => (hub = undefined),
    update: (change: (state: AppState) => Partial<AppState>) =>
      store.update((state) => ({ ...state, ...change(state) })),
  };
}

describe("the hub's snapshot", () => {
  test("a freshly opened hub renders the full current settings", () => {
    const { store, open, rendered } = hubHarness();
    open();
    expect(rendered()).toEqual(toSnapshot(store.state));
    expect(rendered()?.settings.dictionary).toHaveLength(1000);
  });

  test("updates that leave settings alone omit them", () => {
    const { store, open, update, updates, rendered } = hubHarness();
    open();
    update(() => ({ session: { phase: "recording", id: "s1", mode: "hold", pressedAt: 0 } }));
    update(() => ({ microphoneTest: { kind: "starting" } }));
    update(() => ({ account: { kind: "signedOut" } }));

    expect(updates()).toHaveLength(3);
    for (const sent of updates()) expect(sent).not.toHaveProperty("settings");
    expect(rendered()).toEqual(toSnapshot(store.state));
  });

  test("settings, dictionary, snippet, and transform edits reach the hub at once", () => {
    const { store, open, update, updates, rendered } = hubHarness();
    open();
    const edits: ((settings: AppState["settings"]) => Partial<AppState["settings"]>)[] = [
      () => ({ alwaysShowPill: !DEFAULT_SETTINGS.alwaysShowPill }),
      (settings) => ({
        dictionary: [
          ...settings.dictionary,
          { id: "new", phrase: "Kubernetes", replacement: null },
        ],
      }),
      () => ({
        snippets: [
          { id: "s", trigger: "sig", expansion: "Best, Ada", expansionHtml: null, enabled: true },
        ],
      }),
      (settings) => ({
        transforms: { ...settings.transforms, enabled: !settings.transforms.enabled },
      }),
    ];
    for (const edit of edits) {
      update(({ settings }) => ({ settings: { ...settings, ...edit(settings) } }));
      expect(updates().at(-1)?.settings).toEqual(store.state.settings);
      expect(rendered()).toEqual(toSnapshot(store.state));
    }
  });

  test("an update that lands before hydration waits for getSnapshot unless it carries settings", () => {
    const { settings, ...update } = toSnapshot(initialState());
    expect(applySnapshotUpdate(null, update)).toBeNull();
    expect(applySnapshotUpdate(null, { ...update, settings })).toEqual({ ...update, settings });
  });

  test("a hub reopened after missing a settings change renders the current settings", () => {
    const { store, open, close, update, updates, rendered } = hubHarness();
    open();
    close();
    update(({ settings }) => ({ settings: { ...settings, dictionary: [] } }));
    open();
    update(() => ({ loginItem: "on" }));

    expect(updates()).toHaveLength(1);
    expect(updates()[0]).not.toHaveProperty("settings");
    expect(rendered()).toEqual(toSnapshot(store.state));
    expect(rendered()?.settings.dictionary).toEqual([]);
  });
});
