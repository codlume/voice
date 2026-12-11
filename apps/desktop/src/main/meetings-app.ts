import { readFileSync } from "node:fs";
import * as NodePath from "node:path";
import { isDeepStrictEqual } from "node:util";

import {
  BrowserWindow,
  nativeTheme,
  powerMonitor,
  safeStorage,
  screen,
  type WebPreferences,
} from "electron";

import {
  Channel,
  toNotepadSnapshot,
  type NotepadApi,
  type NotepadSnapshot,
} from "../shared/api.ts";
import {
  meetingToggle,
  parseMeetingId,
  meetingToggleLabels,
  type MeetingId,
  type MeetingToggle,
} from "../shared/meetings.ts";
import { writeFileAtomic } from "./atomic-file.ts";
import type { Log } from "./diagnostics-scrub.ts";
import { registerMeetingControls } from "./hub-commands.ts";
import type { Commands } from "./ipc.ts";
import { dismiss, follow, promptFor, raise } from "./meeting-focus.ts";
import { createMeetingRecorder, type MeetingRecorder } from "./meeting-recorder.ts";
import { createMeetingSummarizer } from "./meeting-summary.ts";
import { createMeetingVoices, type MeetingVoices } from "./meeting-voices.ts";
import { createMeetingsStore, type MeetingsStore } from "./meetings-store.ts";
import { createNotepad, parseBounds, type NotepadOpening } from "./notepad-window.ts";
import { openPeopleStore, type PeopleStore } from "./people-store.ts";
import type { HelperCommand, HelperEvent } from "./protocol.ts";
import type { AppState, Store } from "./store.ts";
import type { TrayMeeting } from "./tray.ts";
import type { TransformModel } from "./transform-model.ts";
import { uiText } from "./ui-text.ts";

type MeetingsAppDeps = {
  userData: string;
  store: Store;
  send: (command: HelperCommand) => boolean;
  transformModel: TransformModel;
  hub: () => BrowserWindow | undefined;
  showMeeting: (id: MeetingId, options: { activate: boolean }) => void;
  refreshTray: () => void;
  assertNotRestarting: () => void;
  refuseWhenLocked: () => boolean;
  notepadWindow: { webPreferences: WebPreferences; load: (window: BrowserWindow) => void };
  log: Log;
};

export type MeetingsApp = {
  store: MeetingsStore;
  recorder: MeetingRecorder;
  voices: MeetingVoices;
  people: PeopleStore;
  onHelperEvent(event: HelperEvent): void;
  helperExited(): void;
  trayItem(): TrayMeeting;
  openNotepad(): void;
  focusChanged(state: AppState, previous: AppState): void;
  settingsChanged(): void;
  raiseRestartBlocked(id: MeetingId): void;
  dispose(): void;
  settled(): Promise<void>;
};

export function createMeetingsApp(deps: MeetingsAppDeps): MeetingsApp {
  const { store, log } = deps;
  const dir = NodePath.join(deps.userData, "meetings");
  const toHub = (channel: (typeof Channel)[keyof typeof Channel], payload: unknown) => {
    const hub = deps.hub();
    if (hub && !hub.isDestroyed()) hub.webContents.send(channel, payload);
  };

  let trayMeeting: MeetingToggle["kind"] = "start";
  const meetings = createMeetingsStore({
    dir,
    log,
    onChange: (change) => {
      toHub(Channel.meetings, change);
      store.update((s) => ({ ...s, meeting: follow(s.meeting, meetings.state().meetings) }));
      syncNotepad();
      const next = meetingToggle(meetings.state().meetings).kind;
      if (next === trayMeeting) return;
      trayMeeting = next;
      deps.refreshTray();
    },
  });
  const people = openPeopleStore({
    file: NodePath.join(deps.userData, "people.json"),
    crypto: {
      available: () => safeStorage.isEncryptionAvailable(),
      encrypt: (text) => safeStorage.encryptString(text),
      decrypt: (data) => safeStorage.decryptString(data),
    },
    log,
  });
  const voices = createMeetingVoices({ dir, meetings, people, log });
  const recorder = createMeetingRecorder({
    store: meetings,
    voices,
    summarizer: createMeetingSummarizer({ store: meetings, model: deps.transformModel, log }),
    dir,
    send: deps.send,
    capture: () => ({
      language: store.state.settings.dictationLanguage,
      microphone: store.state.settings.microphone,
    }),
    systemAudioSupported: () => store.state.permissions.systemAudio !== "unavailable",
    onTranscript: (change) => {
      toHub(Channel.meetingTranscript, change);
      if (notepad.meetingId() === change.id) notepad.send(Channel.meetingTranscript, change);
    },
    onPartial: (partial) => {
      toHub(Channel.meetingPartial, partial);
      if (notepad.meetingId() === partial.id) notepad.send(Channel.meetingPartial, partial);
    },
    onNotice: (id, notice) => {
      log(`meetings: ${id} notice ${notice.kind}`);
      store.update((s) => ({ ...s, meeting: raise(s.meeting, id, notice, Date.now()) }));
      if (notice.kind === "summaryReady" && notice.open) deps.showMeeting(id, { activate: false });
    },
    log,
  });

  const boundsFile = NodePath.join(deps.userData, "notepad.json");
  const notepad = createNotepad({
    create: (options) => {
      const window = new BrowserWindow(options);
      const commands: Commands<NotepadApi> = window.webContents.ipc;
      registerMeetingControls(commands, { store, meetings, meetingRecorder: recorder, log });
      commands.handle(Channel.getNotepad, notepadState);
      commands.handle(Channel.viewMeetingSummary, (_event, raw: unknown) => {
        const id = parseMeetingId(raw);
        if (id && meetings.get(id)) deps.showMeeting(id, { activate: true });
      });
      commands.handle(Channel.dismissMeetingPrompt, () => {
        const { raised } = store.state.meeting;
        if (raised?.prompt.kind === "silence") recorder.keepRecording(raised.id);
        store.update((s) => ({ ...s, meeting: dismiss(s.meeting) }));
      });
      deps.notepadWindow.load(window);
      return window;
    },
    webPreferences: deps.notepadWindow.webPreferences,
    dark: () => nativeTheme.shouldUseDarkColors,
    workAreas: () => ({
      all: screen.getAllDisplays().map(({ workArea }) => workArea),
      primary: screen.getPrimaryDisplay().workArea,
    }),
    saved: readBounds(boundsFile),
    save: (bounds) => {
      writeFileAtomic(boundsFile, JSON.stringify(bounds), { mode: 0o600 }).catch((error: unknown) =>
        log(`notepad: saving its place failed (${String(error)})`),
      );
    },
  });

  function notepadState(): NotepadSnapshot | null {
    const id = notepad.meetingId();
    const meeting = id && meetings.get(id);
    if (!meeting) return null;
    return toNotepadSnapshot(store.state, {
      meeting,
      prompt: promptFor(meeting, store.state.meeting),
    });
  }
  let sentNotepad: NotepadSnapshot | null = null;
  function syncNotepad() {
    if (notepad.meetingId() === null) return;
    const next = notepadState();
    if (next === null) {
      notepad.close();
      return;
    }
    if (isDeepStrictEqual(next, sentNotepad)) return;
    sentNotepad = next;
    notepad.send(Channel.notepad, next);
  }
  function openNotepad(
    opening: NotepadOpening,
    id: MeetingId | null = store.state.meeting.current?.id ?? null,
  ) {
    const target = id ?? notepad.meetingId();
    if (!target) return;
    notepad.open(target, opening);
    sentNotepad = null;
    syncNotepad();
  }

  function toggle(from: "shortcut" | "tray") {
    try {
      deps.assertNotRestarting();
    } catch (error) {
      log(`meetings: ${from} toggle refused (${String(error)})`);
      return;
    }
    const starts = meetingToggle(meetings.state().meetings).kind === "start";
    if (starts && deps.refuseWhenLocked()) {
      log(`meetings: ${from} start refused, sign-in required`);
      return;
    }
    recorder.toggle().then(
      (result) => {
        if (result.kind === "refused") log(`meetings: ${from} toggle refused (${result.message})`);
      },
      (error) => log(`meetings: ${from} toggle failed (${String(error)})`),
    );
  }

  recorder.recover().catch((error) => log(`meetings: recovery failed (${String(error)})`));
  // A launch finishes what turning Recognize voices off or renaming a person started.
  meetings
    .loaded()
    .then(async () => {
      if (!voices.recognizing()) await voices.forgetAll();
      await voices.syncNames();
    })
    .catch((error) => log(`meetings: voices check failed (${String(error)})`));
  // The expiry timer counts awake time only, so a window that ended during sleep ends on wake.
  powerMonitor.on("resume", () => {
    meetings.expire().catch((error) => log(`meetings: expiry failed (${String(error)})`));
  });

  return {
    store: meetings,
    recorder,
    voices,
    people,
    onHelperEvent(event) {
      if (event.type === "meeting.shortcut" && store.state.settings.meetingShortcut !== null) {
        toggle("shortcut");
      }
      if (event.type === "meeting.models.status") {
        const speakerModel = event.state;
        store.update((s) => (s.speakerModel === speakerModel ? s : { ...s, speakerModel }));
      }
      recorder.onHelperEvent(event);
    },
    helperExited: recorder.helperExited,
    trayItem: () => ({
      toggle: trayMeeting,
      item: {
        id: "meeting",
        label: uiText(meetingToggleLabels[trayMeeting]),
        enabled: trayMeeting !== "wait",
        click: () => toggle("tray"),
      },
    }),
    openNotepad: () => openNotepad("focused"),
    focusChanged(state, previous) {
      const { current } = state.meeting;
      const started = current && current.id !== previous.meeting.current?.id;
      const prompt = current && promptFor(current, state.meeting);
      const before =
        previous.meeting.current && promptFor(previous.meeting.current, previous.meeting);
      const asks = prompt && prompt.kind !== "notice" && prompt.kind !== before?.kind;
      if (current && (asks || (started && current.status.kind === "starting"))) {
        openNotepad("inactive", current.id);
      } else {
        syncNotepad();
      }
    },
    settingsChanged: syncNotepad,
    raiseRestartBlocked(id) {
      const notice = { kind: "restartBlocked" } as const;
      store.update((s) => ({ ...s, meeting: raise(s.meeting, id, notice, Date.now()) }));
    },
    dispose: recorder.dispose,
    settled: () => recorder.settled().then(meetings.settled),
  };
}

function readBounds(file: string) {
  try {
    return parseBounds(JSON.parse(readFileSync(file, "utf8")));
  } catch {
    return null;
  }
}
